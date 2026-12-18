'use strict'
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { WebSocket } = require('ws')
const { createRaceServer, raceFactory, simulationSource } = require('./server.cjs')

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

function roomSource(...extra){
  return ['track','roster','damage','skid','strategy','pit','flags','helmet','ragdoll','scatter-gear','foot','midway','freeride','kart','rescue','music','race',...extra]
    .map(f=>readFileSync(join(__dirname,'..','public',f+'.js'),'utf8')).join('\n;\n')
}

// Exercise the actual front-end room and frame handlers over loopback
// sockets. The DOM, buttons and clock are the only stand-ins for a browser.
function gameClient(peer,options){
  const source=[simulationSource(),...['wreckage','online'].map(name=>
    readFileSync(join(__dirname,'..','public',name+'.js'),'utf8'))].join('\n;\n')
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
    ...(options.event?{RaceDesk:{options:()=>({event:options.event,rules:options.rules,activities:options.activities}),syncRoom(){}}}:{}),
    Timing:{footStart:!!options.footStart},Garage:{modal(){},options:()=>options,label:t=>t,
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
  $('noAI').checked=!!options.noAI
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

// Use real compact messages with a deterministic simulation clock. An
// explicit null override simulates a tab that stopped sending controls.
async function chaosRoom(t,drivers,options={}){
  const {connect,advance}=await setup(t,true)
  const peers=[]
  const all=type=>Promise.all(peers.map(p=>p.receive(type)))
  for(const driver of drivers){
    const peer=gameClient(await connect(),{series:'chaos',track:'indy',noAI:true,footStart:true,
      gridSize:6,laps:1,level:'medium',drivers:[driver],compounds:['medium'],...options})
    peer.open(peers[0]?.$('invite').textContent)
    peers.push(peer)
    await all('room')
  }
  const [host]=peers
  host.$('launch').onclick()
  await all('state')
  async function tick(n=1,overrides=[]){
    for(let i=0;i<n;i++){
      await Promise.all(peers.map((p,j)=>overrides[j]===null?null:p.input(overrides[j])))
      advance(200)
      await all('state')
      for(const p of peers.slice(1))assert.deepEqual(p.snapshot,host.snapshot)
    }
  }
  return {peers,tick}
}

module.exports={origin,setup,roomSource,gameClient,chaosRoom}
