'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const vm=require('node:vm')
const Race=require('../public/chariot/race.js')
const protocol=require('../server/chariot.cjs')
const script=readFileSync(join(__dirname,'../public/chariot/online.js'),'utf8')
const opts={laps:3,difficulty:'normal',team:4,footStart:true}
const teams=[4,7,1,6,0,3,2,5]

// Use the server's actual column order and input decoder with a controlled
// clock. No WebSocket dependency or open port is required for the site build.
function driver(persistent=false){
  let now=0,nextTimer=1
  const sockets=[],timers=new Map(),errors=[],starts=[],left=[]
  function schedule(callback,ms,repeat=false){
    const key=nextTimer++
    timers.set(key,{time:now+ms,callback,repeat:repeat?ms:0})
    return key
  }
  function tick(ms){
    const end=now+ms
    while(true){
      const entry=[...timers].sort((a,b)=>a[1].time-b[1].time)[0]
      if(!entry||entry[1].time>end)break
      const [key,timer]=entry
      now=timer.time
      if(timer.repeat)timer.time+=timer.repeat
      else timers.delete(key)
      timer.callback()
    }
    now=end
  }
  class Socket{
    constructor(url){this.url=url;this.sent=[];this.readyState=0;this.bufferedAmount=0;sockets.push(this)}
    send(s){assert.equal(this.readyState,1);this.sent.push(JSON.parse(s))}
    open(){this.readyState=1;this.onopen()}
    receive(packet){this.onmessage({data:JSON.stringify(packet)})}
    close(){if(this.readyState===3)return;this.readyState=3;this.onclose?.()}
    seat(slot=0,count=8,extra={}){
      const room={code:'AA222B',peers:[{slot}],options:{...opts,teams:teams.slice(0,count)}}
      protocol.lobby(room,(p,m)=>this.receive({...m,...extra}))
    }
    state(time,update={},extra={}){
      const rows=teams.map((_,id)=>{
        const r={s:0,x:0,speed:0,hp:100,stamina:100,walk:null,out:false,finished:false,
          ...(id===net.room.teams[net.room.slot]?update:{})}
        return net.room.fields.map(k=>r[k])
      })
      this.receive({type:'state',count:0,frame:Math.round(time*90),ended:false,
        state:{time,laps:3,difficulty:'normal',footStart:true,rows,wrecks:[],events:[]},...extra})
    }
  }
  const clear=key=>timers.delete(key)
  const env=vm.createContext({CircusRace:Race,WebSocket:Socket,performance:{now:()=>now},
    setTimeout:schedule,clearTimeout:clear,setInterval:(fn,ms)=>schedule(fn,ms,true),clearInterval:clear})
  if(persistent)env.RoomLink=class extends Socket{
    static saved(){return 'AA222B'}
    constructor(url,callbacks){super(url);this.callbacks=callbacks}
    connect(packet){this.readyState=1;this.send(JSON.stringify(packet))}
    drop(){this.readyState=0;this.callbacks.lost()}
    receive(packet){this.readyState=1;this.callbacks.message(packet)}
  }
  vm.runInContext(script,env)
  const net=new env.CircusOnline({
    error:(message,retry)=>errors.push({message,retry}),start:(view,count)=>starts.push({view,count}),
    left:slot=>left.push(slot)
  })
  function ready(slot=0){
    net.connect(opts,slot?'aa222b':'')
    const ws=sockets.at(-1)
    ws.open();ws.seat(slot)
    return ws
  }
  return {net,sockets,timers,starts,errors,left,ready,tick}
}

test('chariot host creates a foot start and can retry a busy launch without sending duplicate starts',()=>{
  const {net,ready,errors}=driver(),ws=ready()
  assert.match(ws.url,/\/chariot$/)
  assert.deepEqual(ws.sent[0],{type:'create',wire:1,...opts})
  assert.ok(net.connected&&!net.active)
  ws.seat(0,1)
  assert.equal(net.start(),false)
  ws.seat(0,2)
  assert.ok(net.start())
  assert.equal(net.start(),false)
  ws.receive({type:'error',message:'Busy',retry:true})
  assert.deepEqual(errors,[{message:'Busy',retry:true}])
  assert.ok(net.start())
  assert.equal(ws.sent.filter(m=>m.type==='start').length,2)
})

test('a reindexed lobby binds the right team and keeps the audio and camera target across snapshots',()=>{
  const {net,ready,starts,left}=driver(),ws=ready(7)
  assert.deepEqual(ws.sent[0],{type:'join',wire:1,team:4,code:'AA222B'})
  ws.seat(4,5)
  assert.equal(net.start(),false)
  ws.state(0,{s:0,startRun:true},{count:3})
  const view=net.state,p=view.player
  assert.ok(net.active&&view.footStart&&p.startRun)
  assert.equal(p,view.racers[0])
  assert.equal(p.name,Race.teams[0].name)
  assert.equal(starts[0].count,3)
  ws.state(.04,{s:1})
  ws.receive({type:'left',slot:2})
  assert.equal(net.state,view)
  assert.equal(net.state.player,p)
  assert.equal(starts.length,1)
  assert.deepEqual(left,[2])
})

test('jitter cannot rewind the countdown or release a roll before the start signal',()=>{
  const {net,ready,tick}=driver(),ws=ready()
  ws.state(0,{},{count:2.05,frame:85})
  tick(70)
  const last=net.advance({})
  assert.ok(last<2)
  ws.state(0,{},{count:2.01,frame:89})
  assert.equal(net.advance({}),last)
  ws.state(0,{},{count:.02,frame:268})
  tick(70)
  assert.ok(net.advance({action:'roll'})>0)
  assert.equal(net.actionSeq,0)
  ws.state(.02,{},{frame:272})
  assert.equal(net.advance({action:'roll'}),0)
  assert.equal(net.actionSeq,1)
})

test('the client interpolates over the lap seam, preserves a parked cart, and snaps remounts and falls',()=>{
  const {net,ready,tick}=driver(),ws=ready()
  const s=Race.LENGTH
  ws.state(1,{s:s-.5,x:-4})
  tick(50);ws.state(1.05,{s:s+.5,x:-2})
  tick(25);net.advance({})
  const p=net.state.player
  assert.ok(Math.abs(p.s-s)<1e-6&&Math.abs(p.x+3)<1e-6)
  const walk=(x,yaw,stun=0)=>({x,s:-3,vx:0,vy:0,yaw,stride:yaw,stun})
  tick(25);ws.state(1.10,{s:20,x:-1,walk:walk(2,3)})
  tick(25);net.advance({})
  assert.equal(p.walk.x,2)
  tick(25);ws.state(1.15,{s:20,x:-1,walk:walk(2.4,-3)})
  tick(25);net.advance({})
  assert.equal(p.x,-1)
  assert.ok(Math.abs(p.walk.x-2.2)<1e-6)
  assert.ok(Math.abs(p.walk.yaw-Math.PI)<1e-6)
  tick(100);net.advance({})
  assert.equal(p.walk.x,2.4)
  ws.state(1.20,{s:20,x:-1,walk:walk(3,0,1)})
  net.advance({})
  assert.equal(p.walk.x,3)
  ws.state(1.25,{s:21,x:-.7})
  net.advance({})
  assert.equal(p.walk,null)
  assert.equal(p.s,21)
  ws.state(1.30,{s:22,out:true})
  net.advance({})
  assert.equal(p.s,22)
})

test('presses survive a quick release, repeat to acknowledgement, and reach the server once each',()=>{
  const {net,ready,tick}=driver(),ws=ready(1)
  ws.state(0,{}, {count:2})
  tick(20);net.advance({action:'roll'})
  assert.equal(ws.sent.at(-1).action,null)
  ws.state(1)
  tick(20);net.advance({action:'toggle',bash:1})
  tick(20);net.advance({})
  tick(20);net.advance({bash:-1})
  assert.equal(ws.sent.at(-1).action,'toggle')
  assert.equal(ws.sent.at(-1).bash,0)
  const peer={seq:-1,pulses:[],actionAck:0,queued:0}
  const race=protocol.race({...opts,teams})
  const consume=m=>protocol.input(peer,m,100,(p,err)=>assert.fail(err))
  ws.sent.filter(m=>m.type==='input').forEach(consume)
  assert.equal(peer.pulses[0].action,'toggle')
  race.step(1/90,[null,peer],110)
  assert.equal(peer.actionAck,1)
  assert.equal(peer.pulses.length,0)
  ws.state(1.05,{}, {actions:[0,peer.actionAck],ack:[0,peer.seq]})
  tick(20);net.advance({walkX:-.7,walkY:1})
  consume(ws.sent.at(-1))
  assert.equal(peer.pulses[0].bash,-1)
  assert.equal(peer.input.walkX,-.7)
  race.step(1/90,[null,peer],120)
  assert.equal(peer.actionAck,2)
  ws.state(1.1,{}, {actions:[0,2],ack:[0,peer.seq]})
  tick(60);net.advance(null)
  assert.equal(ws.sent.at(-1).walkY,0)
  assert.equal(ws.sent.at(-1).actionSeq,0)
})

test('slow and suspended clients release their controls without growing an input queue',()=>{
  const {net,ready,tick,errors,timers}=driver(),ws=ready()
  ws.state(1)
  ws.bufferedAmount=9000
  const before=ws.sent.length
  tick(35);net.advance({push:1,action:'roll'})
  tick(200)
  assert.equal(ws.sent.length,before)
  ws.bufferedAmount=0
  tick(60)
  assert.equal(ws.sent.at(-1).push,1)
  tick(200)
  assert.equal(ws.sent.at(-1).push,0)
  assert.equal(ws.sent.at(-1).action,null)
  tick(12000)
  assert.equal(timers.size,0)
  assert.equal(errors.length,1)
  assert.equal(net.active,false)
})

test('cold startup retries stop cleanly after cancellation or an explicit join failure',()=>{
  const {net,sockets,tick,timers,errors}=driver()
  net.connect(opts)
  tick(17500)
  assert.equal(sockets[0].readyState,3)
  tick(1400)
  assert.equal(sockets.length,2)
  const old=sockets[1]
  old.close()
  net.stop()
  tick(90000)
  assert.equal(sockets.length,2)
  net.connect(opts,'AA222B')
  old.receive({type:'error',message:'stale'})
  assert.equal(errors.length,0)
  sockets[2].receive({type:'error',message:'Room full.'})
  assert.deepEqual(errors,[{message:'Room full.',retry:false}])
  assert.equal(timers.size,0)
})

test('an unreachable server times out and an incompatible server leaves no active socket',()=>{
  const {net,sockets,tick,timers,errors}=driver()
  net.connect(opts)
  tick(85000)
  assert.ok(sockets.length>1)
  assert.equal(errors.length,1)
  assert.ok(sockets.every(ws=>ws.readyState===3))
  assert.equal(timers.size,0)
  net.connect(opts)
  const ws=sockets.at(-1)
  ws.open()
  ws.receive({type:'room',wire:2})
  assert.equal(errors.length,2)
  assert.equal(ws.readyState,3)
  assert.equal(timers.size,0)
})

test('duplicate frames do not repeat impact events and normal closure retains final standings',()=>{
  const {net,ready,tick,errors,timers}=driver(),ws=ready()
  ws.state(1)
  const packet={type:'state',frame:95,count:0,state:{time:1.06,rows:teams.map(()=>net.room.fields.map(()=>null)),
    events:[{type:'wreck',id:2}],wrecks:[{id:2}]}}
  ws.receive(packet)
  ws.receive(packet)
  assert.equal(net.state.events.length,1)
  ws.state(1.1,{finished:true,place:3},{ended:true})
  tick(90000)
  assert.ok(net.ended&&net.state.done&&!net.active&&!net.connected)
  assert.equal(net.state.player.place,3)
  assert.equal(errors.length,0)
  assert.equal(timers.size,0)
})

test('a client reconstructs the shared inventory and disables actions against old servers',()=>{
  const {net,ready,tick}=driver(),ws=ready()
  const walk={x:-12.9,s:8,roll:0,guard:0,stun:0}
  ws.state(0,{walk})
  assert.equal(Race.laurelTarget(net.state,net.state.player),null)
  const rows=net.state.racers.map(racer=>net.room.fields.map(name=>racer[name]))
  function inventory(frame,mask,drops=[]){
    ws.receive({type:'state',count:0,frame,ended:false,
      state:{time:frame/90,rows,laurels:{mask,drops},wrecks:[],events:[]}})
  }
  inventory(4,1)
  assert.equal(net.state.laurels.length,1)
  assert.ok(Race.laurelTarget(net.state,net.state.player).ready)
  tick(20)
  net.advance({action:'use'})
  assert.equal(ws.sent.at(-1).action,'use')
  inventory(8,0,[[0,55,2]])
  assert.deepEqual(JSON.parse(JSON.stringify(net.state.laurels)),[{s:55,x:2,index:0,dropped:true}])
  assert.equal(Race.laurelTarget(net.state,net.state.player).ready,false)
  inventory(12,0)
  assert.equal(Race.laurelTarget(net.state,net.state.player),null)
})


test('a returning chariot starts at the server acknowledgements without replaying a stale tap',()=>{
  const {net,sockets,tick,starts,errors}=driver(true)
  net.connect(opts,net.saved,true)
  const link=sockets[0]
  assert.deepEqual(link.sent[0],{type:'resume',code:'AA222B'})
  const room={persistent:true,phase:'race',host:1,round:3,away:[],gone:[]}
  link.seat(1,2,room)
  link.state(1,{s:5},{ack:[1,40],actions:[0,8]})
  assert.equal(link.sent.at(-1).seq,41)
  tick(25)
  net.advance({push:1,action:'toggle'})
  assert.equal(link.sent.at(-1).actionSeq,9)
  const sent=link.sent.length
  link.drop()
  tick(15000)
  net.advance({action:'retire'})
  link.seat(1,2,room)
  tick(300)
  assert.equal(link.sent.length,sent)
  link.state(1,{s:11},{ack:[1,62],actions:[0,9]})
  assert.equal(starts.length,1)
  assert.equal(net.state.player.s,11)
  assert.equal(link.sent.at(-1).seq,63)
  assert.equal(link.sent.at(-1).push,0)
  assert.equal(link.sent.at(-1).action,null)
  assert.equal(link.sent.at(-1).actionSeq,0)
  tick(25)
  net.advance({action:'roll'})
  assert.equal(link.sent.at(-1).actionSeq,10)
  assert.deepEqual(errors,[])
})

test('the new host can relaunch from the same chariot lobby with a clean race clock and inputs',()=>{
  const {net,sockets,tick,starts,errors}=driver(true)
  net.connect(opts,'AA222B')
  const link=sockets[0],room={persistent:true,phase:'lobby',host:1,round:4,gone:[]}
  link.seat(1,2,{...room,away:[0]})
  assert.equal(net.start(),false)
  link.seat(1,2,{...room,away:[]})
  assert.ok(net.start())
  link.state(4)
  tick(25)
  net.advance({action:'retire'})
  assert.equal(link.sent.at(-1).actionSeq,1)
  link.state(5,{out:true},{ended:true})
  assert.ok(net.connected&&net.ended)
  link.seat(1,2,{...room,round:5})
  assert.ok(starts[0].view.done)
  assert.equal(net.room.code,'AA222B')
  assert.ok(net.start())
  link.state(0,{s:0},{frame:0,count:3})
  assert.equal(starts.length,2)
  assert.equal(net.count,3)
  assert.equal(net.actionSeq,0)
  assert.equal(link.sent.at(-1).seq,1)
  assert.equal(link.sent.at(-1).action,null)
  assert.equal(sockets.length,1)
  assert.deepEqual(errors,[])
})
