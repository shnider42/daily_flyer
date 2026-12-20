'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const read=name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')
const simulation=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(read).join('\n;\n')
const source=[simulation,...['garage','online','game'].map(read)].join('\n;\n')
const room={type:'room',persistent:true,phase:'lobby',round:0,code:'ABC234',host:0,away:[],gone:[],waiting:[],
  slot:0,players:2,maxPlayers:4,series:'formula',track:'spa',laps:3,level:'basic',gridSize:2,configuredGridSize:6,
  drivers:[null,null],compounds:['medium','soft'],noAI:true,extras:true,solos:true,recovery:true,stunts:true,
  foot:true,karts:true,crew:true,motors:true}
function frame(self={},round=1,ended=false){
  const state=runInNewContext(simulation+'\nonlineRace(opts).snapshot()',{opts:room})
  Object.assign(state.cars.at(-1),self)
  state.count=-1
  return {type:'state',state,round,ended,frame:100,ack:[0,0]}
}

// Real garage, game controls, client and snapshots. Only the browser and
// transport are simulated so this can run without a live socket or ws.
function client(saved='',hash=''){
  const elements={},sent=[],loops=new Set(),location=new URL('https://example.test/'+hash)
  let callbacks
  const noop=()=>{}
  const element=()=>({value:'',dataset:{},style:{setProperty:noop},classList:{toggle:noop},
    querySelector:element,querySelectorAll:()=>[],add:noop,append:noop,replaceChildren:noop,
    setAttribute:noop,scrollIntoView:noop})
  const $=id=>elements[id]??=element()
  class RoomLink{
    static saved(){return saved}
    constructor(url,handlers){callbacks=handlers;this.readyState=1;this.bufferedAmount=0}
    connect(packet){sent.push({...packet})}
    send(text){sent.push(JSON.parse(text))}
    close(){sent.push({type:'leave'})}
  }
  const env={$,RoomLink,location,URLSearchParams,Option:class{},textAt:(id,text)=>{$(id).textContent=text},
    history:{replaceState(a,b,path){location.href=new URL(path,location).href}},
    document:{querySelector:$,querySelectorAll:()=>[],createElement:element},
    window:{addEventListener:noop},navigator:{maxTouchPoints:2},performance:{now:()=>0},
    setInterval:fn=>{loops.add(fn);return fn},clearInterval:fn=>loops.delete(fn),clearTimeout:noop,
    RaceAudio:{silence:noop,unlock:noop,setSpotter:noop},carReport:noop,requestAnimationFrame:noop,
    samples:0,frameSum:0,dirty:true,installRaceViewport:noop,onkeydown:null,onkeyup:null,onblur:null}
  const app=runInNewContext(source+'\n;({Online,Garage,get state(){return state},get me(){return me}})',env)
  if(!saved){$('onlineBtn').onclick();$('createRoom').onclick()}
  return {$,app,location,loops,sent,env,receive:packet=>callbacks.message({...packet}),
    drop(){callbacks.lost();callbacks.status('Reconnecting')}}
}

test('a circuit reconnect waits for a full frame, restores the ignition and drops stale controls',()=>{
  const {app,$,sent,loops,env,receive,drop}=client()
  receive(room)
  receive(frame())
  env.onkeydown({code:'ArrowUp'})
  app.Online.action('exit')
  assert.equal(sent.at(-1).throttle,1)
  assert.equal(loops.size,1)
  drop()
  assert.equal(loops.size,0)
  assert.equal($('roomNotice').hidden,false)
  const before=sent.length
  receive({...room,phase:'race',round:1})
  app.Online.action('exit')
  receive({type:'state',state:{rows:[]}})
  assert.equal(sent.length,before)
  receive(frame({actionSeq:7,engineOff:true}))
  assert.equal(sent.at(-1).throttle,0)
  assert.equal(sent.at(-1).action,undefined)
  assert.equal(sent.at(-1).engineOff,true)
  assert.equal(loops.size,1)
  app.Online.action('exit')
  assert.equal(sent.at(-1).actionSeq,8)
  assert.equal($('roomNotice').hidden,true)
})

test('refresh resumes the saved race, retirement keeps a seat, and only explicit leave clears the code',()=>{
  const {app,$,location,sent,receive,loops}=client(room.code)
  assert.deepEqual(sent[0],{type:'resume',code:room.code})
  receive({...room,phase:'race',round:1,host:1})
  receive(frame())
  assert.equal(location.hash,'#room='+room.code)
  assert.equal($('hudCode').textContent,room.code)
  $('pause').onclick()
  assert.equal($('endHeat').hidden,true)
  $('back').onclick()
  assert.equal(sent.at(-1).type,'return')
  receive({...room,phase:'waiting',round:1,waiting:[0],host:1})
  assert.equal(loops.size,0)
  assert.equal(app.Garage.sheet,'lobby')
  app.Garage.back()
  assert.ok(app.Online.inRoom&&$('launch').hidden&&$('editRoom').hidden)
  receive({...room,phase:'waiting',round:1,waiting:[0],away:[1]})
  assert.equal($('endWaiting').hidden,false)
  $('leaveRoom').onclick()
  assert.equal(location.hash,'')
  assert.equal(sent.at(-1).type,'leave')
  assert.equal(app.Online.inRoom,false)
  assert.equal(app.Garage.sheet,'')
})

test('finish survives lobby updates and host edits, then a rematch starts under the same code',()=>{
  const {app,$,sent,receive,location}=client()
  receive(room)
  $('launch').onclick()
  receive(frame())
  receive(frame({finished:true,finishTime:42,place:1},1,true))
  receive({...room,round:1})
  receive({...room,round:1,away:[1]})
  assert.equal(app.state,'done')
  assert.equal(app.me.finishTime,42)
  assert.equal($('roomBar').hidden,false)
  $('start').onclick()
  assert.equal(app.Garage.sheet,'lobby')
  assert.equal($('launch').hidden,true)
  $('editRoom').onclick()
  $('roomTrack').value='laguna'
  $('roomNoAI').checked=false
  $('applyRoom').onclick()
  assert.deepEqual(sent.at(-1),{type:'setup',track:'laguna',level:'basic',laps:3,gridSize:6,noAI:false,footStart:false})
  receive({...room,round:1})
  $('launch').onclick()
  receive(frame({},2))
  assert.equal(app.state,'run')
  assert.equal(app.me.finished,false)
  assert.equal(app.Garage.sheet,'')
  assert.equal(location.hash,'#room='+room.code)
  assert.equal(sent.filter(m=>m.type==='start').length,2)
  assert.ok(!sent.some(m=>m.type==='leave'))
})

test('an old server cannot silently turn a manual race into automatic',()=>{
  const {app,$,sent,receive}=client()
  assert.equal(sent.at(-1).motors,true)
  receive({...room,motors:undefined})
  assert.equal(app.Online.inRoom,false)
  assert.match($('roomMessage').textContent,/updating/)
})

test('a pending service choice stays on the wire until its own confirmation',()=>{
  const {app,sent,receive,loops}=client()
  receive(room)
  const pit={phase:'parked',manual:true,confirmed:false,remaining:0,line:7004,stop:-14}
  receive(frame({pit}))
  app.Online.order={service:true,box:'soft',repair:true}
  const send=[...loops][0]
  send()
  receive(frame({pit}))
  send()
  for(const input of sent.slice(-2)){
    assert.equal(input.service,true)
    assert.equal(input.box,'soft')
    assert.equal(input.repair,true)
  }
  receive(frame({pit:{...pit,phase:'service',confirmed:true,remaining:2.5}}))
  send()
  assert.equal(app.Online.order,null)
  assert.equal(sent.at(-1).box,null)
  assert.equal(sent.at(-1).service,undefined)
})
