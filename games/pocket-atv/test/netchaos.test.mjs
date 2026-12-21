import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {attachRooms} from '../rooms.mjs'
import {Network,packState,readState} from '../public/net.js'
import {createRider} from '../public/physics.js'
import {createWorld,tracks} from '../public/world.js'

const w=createWorld(0)
const quad=()=>createRider(w)
const runner=(x=20)=>({x,y:2,z:-14,yaw:.25,vx:0,vy:0,vz:0,speed:0,air:0,tumble:0,dive:0,down:false})

test('Only detached or damaged ATVs add a compact tail to the original packet',()=>{
  const s=quad(), packet=packState(s)
  assert.equal(packet.length,20)
  assert.ok(packet.every(Number.isFinite))
  const legacy=readState(packet)
  assert.equal(legacy.hp,100)
  assert.equal(legacy.foot,null)
  assert.deepEqual(packState({...s,hp:74}),[...packet,[74]])
  const frozen={...s,hp:0,fire:0,boom:1.8,down:true,crash:.1,launched:true,ragX:8,ragY:1,ragZ:11}
  const rag=packState(frozen),received=readState(rag)
  assert.equal(received.ragX,8)
  assert.ok(received.down && received.launched && received.hp===0 && received.boom===1.8)
  assert.equal(readState(rag.slice(0,-1)).hp,100)
  const f={...runner(),air:.83,tumble:4.22,dive:.55,vx:23,deck:{speed:23,yaw:Math.PI/2}}
  const moving=packState({...s,deck:f.deck,foot:f,hp:9.15,fire:3.29})
  const copy=readState(moving)
  assert.equal(copy.hp,9.15)
  assert.equal(copy.fire,3.29)
  assert.equal(copy.vx,23)
  const {deck,...body}=f
  assert.deepEqual(copy.foot,body)
  assert.ok(JSON.stringify(moving).length<250)
})

test('Reject malformed, out-of-range and nonfinite damage or runner data',()=>{
  const p=packState({...quad(),foot:runner()}),extra=p.pop()
  for (const malformed of [[],[-1],[101],[0,1,99,0],[0,1,0,3],[...extra,0],extra.slice(1)]) {
    assert.equal(readState([...p,malformed]),null)
  }
  for (const [key,bad] of [['x',null],['z',NaN],['yaw',Infinity],['vy',-250],['tumble',-1]]) {
    const a=extra.slice()
    a[4+Object.keys(runner()).indexOf(key)]=bad
    assert.equal(readState([...p,a]),null)
  }
})

test('Runner interpolates across the angle seam independently and recovery snaps both bodies',()=>{
  const n=new Network(null,'ws://127.0.0.1'),s=quad()
  n.room={players:[{id:'other',online:true}]}
  let now=166
  n._time=()=>now
  n._lag=16
  const feed=(t,state)=>n._rows([['other',t,packState(state)]])
  feed(100,{...s,x:2,vx:8,foot:{...runner(),yaw:3.13,vx:-4}})
  feed(200,{...s,x:4,vx:8,foot:{...runner(19),yaw:-3.13,vx:-4}})
  const mid=n.remote('other')
  assert.equal(mid.x,3)
  assert.equal(mid.foot.x,19.5)
  assert.ok(Math.abs(mid.foot.yaw-Math.PI)<.001)
  now=316
  assert.equal(n.remote('other').foot.x,18.6)
  assert.equal(n.remote('other').x,4.8)
  // A caller moving the preview rig must not change its buffered samples.
  n.remote('other').foot.x=500
  assert.equal(n.remote('other').foot.x,18.6)
  feed(310,{...s,x:5,foot:{...runner(18),down:true,vx:10}})
  now=400
  assert.equal(n.remote('other').foot.x,18)
  feed(400,{...s,x:6,foot:runner(22)})
  assert.equal(n.remote('other').foot.x,22)
  feed(410,{...s,x:12})
  assert.equal(n.remote('other').foot,null)
  assert.equal(n.remote('other').x,12)
  feed(420,{...s,crash:.1,down:true,ragX:20})
  feed(430,{...s,x:1,ragX:0})
  assert.equal(n.remote('other').crash,0)
  assert.equal(n.remote('other').x,1)
})

async function until(check) {
  const end=Date.now()+3000
  while(!check()){
    if(Date.now()>end)assert.fail('No matching room update')
    await sleep(10)
  }
}
async function multiplayer(t,mode,track=0){
  let offset=0
  const server=createServer(),wss=attachRooms(server,{clock:()=>Date.now()+offset})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const riders=[],blasts=[]
  function connect(){
    const n=new Network((e,data)=>{if(e==='blast')blasts.push(data)},'ws://127.0.0.1:'+server.address().port+'/ws')
    riders.push(n)
    return n
  }
  t.after(async()=>{
    for(const n of riders)n.leave()
    for(const ws of wss.clients)ws.terminate()
    wss.close()
    await new Promise(resolve=>server.close(resolve))
  })
  const host=connect()
  host.create({name:'Host',mode,track})
  await until(()=>host.room)
  const join=async()=>{
    const n=connect()
    n.join({name:'Guest',code:host.room.code})
    await until(()=>n.room)
    return n
  }
  const guest=await join()
  host.start()
  await until(()=>guest.room.phase==='playing')
  offset+=7500
  const send=(n,s)=>n._post({type:'rider',s:packState(s),brake:74})
  return {host,guest,join,send,blasts,advance:ms=>offset+=ms}
}

test('Late joiners see both bodies and fresh mine checks distinguish the runner from the rolling ATV',async t=>{
  const {host,guest,join,send,blasts,advance}=await multiplayer(t,'chaos')
  const rider={...quad(),hp:0,fire:2.4,foot:runner(46)}
  send(host,rider)
  send(guest,{...quad(),x:-105,foot:runner(47)})
  await until(()=>guest.remote(host.id)?.foot && host.remote(guest.id)?.foot)
  const late=await join()
  const seen=late.remote(host.id)
  assert.equal(seen.hp,0)
  assert.equal(seen.fire,2.4)
  assert.equal(seen.foot.x,46)
  assert.equal(seen.braking,.74)
  host.mine(rider) // The unoccupied quad cannot be the source of the mine.
  host.mine(rider.foot)
  await until(()=>guest.mines.length)
  assert.equal(guest.mines[0].x,46)
  guest.hit(guest.mines[0].id,'quad') // The quad is too far away for this hint.
  await until(()=>blasts.length===3)
  assert.ok(blasts.every(b=>b.victim===guest.id && b.target==='foot'))
  advance(3500)
  send(host,rider)
  send(guest,{...quad(),x:45,z:-14,foot:runner(-80)})
  host.mine(rider.foot)
  await until(()=>guest.mines.length)
  guest.hit(guest.mines[0].id)
  await until(()=>blasts.length===6)
  assert.ok(blasts.slice(3).every(b=>b.target==='quad'))
  advance(3500)
  send(host,rider)
  send(guest,{...quad(),x:46,z:-14,foot:runner(47)})
  host.mine(rider.foot)
  await until(()=>guest.mines.length)
  guest.hit(guest.mines[0].id,'foot')
  await until(()=>blasts.length===9)
  assert.ok(blasts.slice(6).every(b=>b.target==='foot'))
  send(host,{...quad(),hp:0,boom:1.4,foot:{...runner(38),down:true}})
  await until(()=>guest.remote(host.id)?.foot.down)
  assert.equal(guest.remote(host.id).boom,1.4)
  send(host,quad())
  await until(()=>guest.remote(host.id)?.hp===100)
  assert.equal(guest.remote(host.id).foot,null)
})

test('Walking, a rider left down, and an empty or wrecked quad cannot reach a race checkpoint',async t=>{
  const {host,guest,send}=await multiplayer(t,'race')
  const gate={...quad(),...w.gates[1]}
  const attempt=async state=>{
    send(host,state)
    await until(()=>guest.remote(host.id)?.score===state.score)
    assert.equal(guest.room.players.find(p=>p.id===host.id).next,1)
  }
  send(host,{...gate,foot:runner(1e5),score:100}) // Rejected before the room scores or rebroadcasts.
  await attempt({...gate,foot:runner(),score:1})
  assert.equal(guest.room.players.find(p=>p.id===host.id).score,1)
  await attempt({...gate,down:true,crash:.1,score:2})
  await attempt({...gate,hp:0,boom:1.5,score:3})
  await attempt({...gate,x:gate.x-12,foot:runner(),score:4})
  await attempt({...gate,x:gate.x+12,score:5}) // Mounting cannot sweep a gate.
  send(host,gate)
  await until(()=>host.me.next===2)
})

test('Mayhem enables mines without laps or a time limit, including on the newest terrain',async t=>{
  const track=tracks.length-1
  const {host,guest,advance,send,blasts}=await multiplayer(t,'mayhem',track)
  assert.equal(guest.room.track,track)
  assert.equal(guest.room.mode,'mayhem')
  const world=createWorld(track),start=host.me.next
  const s={...createRider(world),...world.gates[start]}
  send(host,s)
  send(guest,s)
  await until(()=>guest.remote(host.id))
  assert.equal(host.me.next,start)
  advance(150000)
  send(host,s)
  send(guest,s)
  host.mine(s)
  await until(()=>guest.mines.length)
  guest.hit(guest.mines[0].id)
  await until(()=>blasts.length===2)
  assert.equal(guest.room.phase,'playing')
  assert.equal(guest.me.finish,null)
  assert.equal(guest.me.next,start)
})
