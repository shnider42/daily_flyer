'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const script=readFileSync(require.resolve('../public/room-link.js'),'utf8')
const circuit='wss://localhost/',arena=circuit+'chariot'
const room={type:'room',code:'ACD567',persistent:true,slot:0}
const join={type:'join',code:room.code,wire:2}
const create={type:'create',wire:2,track:'spa'}
const input=JSON.stringify({type:'input',seq:1})
let tokenSeed=0

// One mock browser tab. Share a Map to simulate a refresh or copy it for a
// duplicated tab. WebSocket closures can be delayed well past a new socket.
function client(storage=new Map(),url=circuit){
  let time=0,id=0
  const timers=new Map(),handlers=new Map()
  function later(fn,ms,repeat=false){
    const handle=++id
    timers.set(handle,{fn,due:time+ms,interval:repeat?ms:0})
    return handle
  }
  function tick(ms){
    const end=time+ms
    while(true){
      const next=[...timers].sort((a,b)=>a[1].due-b[1].due)[0]
      if(!next||next[1].due>end)break
      const [handle,t]=next
      time=t.due
      if(t.interval)t.due+=t.interval
      else timers.delete(handle)
      t.fn()
    }
    time=end
  }
  const events={
    addEventListener(name,listener){handlers.set(name,listener)},
    removeEventListener(name){handlers.delete(name)}
  }
  const sockets=[],packets=[],errors=[],statuses=[],lost=[]
  class Socket{
    constructor(endpoint){
      this.url=endpoint;this.readyState=0;this.sent=[];this.bufferedAmount=0
      sockets.push(this)
    }
    open(){this.readyState=1;this.onopen()}
    send(data){assert.equal(this.readyState,1);this.sent.push(JSON.parse(data))}
    close(code=1006){this.readyState=3;this.onclose({code})}
    receive(packet){this.onmessage({data:JSON.stringify(packet)})}
  }
  const clear=h=>timers.delete(h)
  const ctx={
    WebSocket:Socket,
    window:events,document:{...events,hidden:false},navigator:{onLine:true},
    Date:{now:()=>time},Math:Object.assign(Object.create(Math),{random:()=>.5}),
    crypto:{getRandomValues:bytes=>bytes.fill(++tokenSeed)},
    sessionStorage:{
      getItem:key=>storage.get(key)??null,
      setItem:(key,data)=>storage.set(key,data),
      removeItem:key=>storage.delete(key)
    },
    setInterval:(fn,ms)=>later(fn,ms,true),setTimeout:later,clearInterval:clear,clearTimeout:clear
  }
  const RoomLink=runInNewContext(script+'\nRoomLink',ctx)
  const link=new RoomLink(url,{
    message:p=>packets.push({...p}),error:msg=>errors.push(msg),status:msg=>statuses.push(msg),lost:()=>lost.push(true)
  })
  const fire=type=>handlers.get(type)?.handleEvent({type})
  function connect(packet=create){
    link.connect(packet)
    const ws=sockets.at(-1)
    ws.open()
    return ws
  }
  return {link,storage,ctx,fire,connect,RoomLink,tick,timers,handlers,sockets,errors,statuses,lost,packets}
}

test('a lost handshake retries the same private token, then only resumes the acknowledged seat',()=>{
  const c=client(),first=c.connect()
  assert.equal(c.link.readyState,0)
  assert.equal(c.link.send(input),false)
  const {session,...request}=first.sent[0]
  assert.deepEqual(request,create)
  assert.match(session,/^[0-9a-f]{64}$/)
  first.close()
  c.tick(1000)
  const retry=c.sockets[1]
  retry.open()
  assert.deepEqual(retry.sent,first.sent)
  retry.receive(room)
  assert.equal(c.link.readyState,1)
  assert.equal(c.RoomLink.saved(circuit),room.code)
  assert.equal(c.RoomLink.saved(arena),'')
  assert.equal(c.link.send(input),true)
  retry.close()
  assert.equal(c.link.send(input),false)
  assert.equal(c.lost.length,1)
  c.tick(300)
  const resumed=c.sockets[2]
  resumed.open()
  assert.deepEqual(resumed.sent,[{type:'resume',code:room.code,session}])
  assert.equal(c.link.send(input),false)
  first.receive({type:'replaced'})
  retry.receive({type:'error',message:'obsolete'})
  retry.close(4001)
  resumed.receive({...room,slot:1})
  assert.equal(c.packets.length,2)
  assert.equal(c.errors.length,0)
  assert.ok(c.statuses.every(msg=>!msg.includes(session)))
  assert.equal(c.link.readyState,1)
  c.link.close()
  assert.deepEqual(resumed.sent.at(-1),{type:'leave'})
  assert.equal(c.RoomLink.saved(circuit),'')
  assert.equal(c.timers.size+c.handlers.size,0)
})

test('pagehide and refresh preserve membership, without sharing a token between circuit and arena',()=>{
  const old=client(),host=old.connect()
  host.receive(room)
  old.fire('pagehide')
  old.tick(200000)
  assert.equal(old.sockets.length,1)
  assert.equal(host.sent.length,1)
  const refreshed=client(old.storage)
  const ws=refreshed.connect({type:'resume',code:room.code})
  assert.deepEqual(ws.sent[0],{type:'resume',code:room.code,session:host.sent[0].session})
  ws.receive(room)
  const arenaTab=client(old.storage,arena)
  const a=arenaTab.connect({...join,wire:1})
  assert.equal(a.sent[0].type,'join')
  assert.notEqual(a.sent[0].session,ws.sent[0].session)
  a.receive({...room,code:room.code})
  refreshed.link.close()
  assert.equal(arenaTab.RoomLink.saved(arena),room.code)
  assert.equal(arenaTab.RoomLink.saved(circuit),'')
})

test('duplicate tab takes over once, replaced socket never retries or erases the winner',()=>{
  for(const closeOnly of [true,false]){
    const old=client(),a=old.connect()
    a.receive(room)
    const duplicate=client(new Map(old.storage))
    const b=duplicate.connect({...join,code:' acd567 '})
    assert.equal(b.sent[0].type,'resume')
    assert.equal(b.sent[0].session,a.sent[0].session)
    b.receive(room)
    if(closeOnly)a.close(4001)
    else a.receive({type:'replaced'})
    old.tick(150000)
    assert.equal(old.sockets.length,1)
    assert.equal(old.RoomLink.saved(circuit),'')
    assert.equal(duplicate.RoomLink.saved(circuit),room.code)
    assert.equal(duplicate.link.readyState,1)
    assert.match(old.errors[0],/another tab/)
  }
})

test('quiet lobby pings are local to the transport, race traffic suppresses them and stale sockets resume',()=>{
  const c=client(),ws=c.connect()
  ws.receive(room)
  c.tick(6000)
  assert.deepEqual(ws.sent.at(-1),{type:'ping'})
  ws.receive({type:'pong'})
  assert.equal(c.packets.length,1)
  for(let i=0;i<10;i++){
    c.tick(3000)
    ws.receive({type:'state',frame:i})
  }
  assert.equal(ws.sent.length,2)
  c.tick(16500)
  assert.equal(c.lost.length,1)
  assert.equal(c.sockets.length,2)
  const resume=c.sockets.at(-1)
  resume.open()
  assert.equal(resume.sent[0].type,'resume')
  resume.receive(room)
  resume.receive({type:'error',message:'wait',retry:true})
  assert.equal(c.packets.at(-1).retry,true)
  assert.equal(c.link.readyState,1)
})

test('offline suspends retries, online resumes immediately, foreground recovers a suspended seat',()=>{
  const c=client(),ws=c.connect(join)
  ws.receive(room)
  c.ctx.navigator.onLine=false
  c.fire('offline')
  c.tick(170000)
  assert.equal(c.sockets.length,1)
  c.ctx.navigator.onLine=true
  c.fire('online')
  assert.doesNotMatch(c.statuses.at(-1),/offline/i)
  c.fire('focus')
  assert.equal(c.sockets.length,2)
  const resumed=c.sockets.at(-1)
  resumed.open()
  resumed.receive(room)
  c.fire('pagehide')
  c.tick(240000)
  c.fire('pageshow')
  assert.equal(c.sockets.length,3)
  c.sockets.at(-1).open()
  assert.equal(c.sockets.at(-1).sent[0].type,'resume')
  assert.deepEqual(c.errors,[])
})

test('a late open cannot replay a stalled handshake, and returning from a frozen tab checks for a stale connection',()=>{
  const c=client()
  c.link.connect(join)
  c.tick(19000)
  const [old,current]=c.sockets
  old.open()
  assert.equal(old.sent.length,0)
  current.open()
  current.receive(room)
  current.bufferedAmount=240
  assert.equal(c.link.bufferedAmount,240)
  c.ctx.document.hidden=true
  c.fire('visibilitychange')
  assert.equal(c.link.readyState,1)
  // Mobile browsers may freeze timers without sending pagehide.
  c.ctx.Date.now=()=>60000
  c.ctx.document.hidden=false
  c.fire('visibilitychange')
  assert.equal(c.link.readyState,0)
  assert.equal(c.link.bufferedAmount,0)
  c.tick(300)
  const next=c.sockets.at(-1)
  next.open()
  assert.deepEqual(next.sent,[{type:'resume',code:room.code,session:current.sent[0].session}])
})

test('a rejected reclaim cannot create a second room, and a timeout keeps the saved secret for manual retry',()=>{
  const c=client(),first=c.connect()
  first.receive(room)
  first.close()
  c.tick(155000)
  assert.equal(c.link.readyState,3)
  assert.equal(c.errors.length,1)
  assert.equal(c.RoomLink.saved(circuit),room.code)
  const ws=c.connect(join)
  assert.equal(ws.sent[0].type,'resume')
  ws.receive({type:'error',message:'Seat expired'})
  const count=c.sockets.length
  c.tick(200000)
  assert.equal(c.sockets.length,count)
  assert.equal(c.RoomLink.saved(circuit),'')
  assert.equal(c.errors.at(-1),'Seat expired')
  assert.equal(c.connect(join).sent[0].type,'join')
})

test('unavailable storage does not prevent a live reconnect, and explicit leave cancels every pending timer',()=>{
  const c=client()
  c.ctx.sessionStorage=null
  const a=c.connect()
  a.receive(room)
  a.close()
  c.tick(300)
  const b=c.sockets[1]
  b.open()
  assert.equal(b.sent[0].session,a.sent[0].session)
  b.close()
  c.link.close()
  c.tick(90000)
  assert.equal(c.sockets.length,2)
  assert.equal(c.timers.size+c.handlers.size,0)
})

test('a late invite waits through quiet minutes and retries a lost socket without claiming a live seat',()=>{
  const c=client(),ws=c.connect(join)
  assert.equal(ws.sent[0].wait,true)
  ws.receive({type:'queued',code:room.code})
  assert.match(c.statuses.at(-1),/next lobby/)
  for(let i=0;i<50;i++){
    c.tick(6000)
    assert.equal(ws.sent.at(-1).type,'ping')
    ws.receive({type:'pong'})
  }
  assert.equal(c.storage.size,0)
  assert.equal(c.link.send(input),false)
  ws.close()
  c.tick(1000)
  const retry=c.sockets[1]
  retry.open()
  assert.deepEqual(retry.sent[0],ws.sent[0])
  retry.receive({type:'queued',code:room.code})
  retry.receive(room)
  assert.equal(c.link.readyState,1)
  assert.equal(c.RoomLink.saved(circuit),room.code)
  c.link.close()
  assert.equal(c.timers.size,0)
})
