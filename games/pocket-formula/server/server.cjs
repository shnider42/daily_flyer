'use strict'
const { createServer } = require('node:http')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { randomInt } = require('node:crypto')
const { WebSocketServer, WebSocket } = require('ws')

const DT = 1 / 90
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const COMPOUNDS = ['soft','medium','hard']
const LEVELS = ['basic','medium','hardcore']
const LAPS = [1,3,5,10]
const TRACKS = ['spa','laguna']
const HOST = 'https://dfe-pocket-formula.onrender.com'
const allowed = origin => origin === HOST ||
  /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(origin)

function raceFactory() {
  // Read only the local game modules. Each factory call gives the room
  // independent car, race, particle, strategy and pit state.
  const files = ['track','roster','damage','skid','strategy','pit','race']
  const source = files.map(f => readFileSync(join(__dirname,'..','public',f+'.js'),'utf8')).join('\n;\n')
  const factory = new Function('module', '"use strict";\n'+source+'\n;return onlineRace;')
  return options => factory(undefined)(options)
}

function inviteCode(rooms) {
  let code
  do {
    code = Array.from({length:6}, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  } while(rooms.has(code))
  return code
}

function neutral(disconnected=false) {
  return { turn:0, throttle:0, box:null, repair:false, disconnected }
}

function control(message) {
  const { turn, throttle, seq, box=null, repair=false } = message
  if (![turn,throttle].every(v => Number.isFinite(v) && Math.abs(v)<=1) ||
      (seq!==undefined && (!Number.isSafeInteger(seq) || seq<0)) ||
      (box!==null && !COMPOUNDS.includes(box)) || typeof repair!=='boolean') return null
  return { turn, throttle, box, repair, disconnected:false }
}

// Each process owns its rooms. Run one instance; a cold start opens a new
// set of rooms. A guest can replace a lobby seat, never a car in a live race.
function createRaceServer({ factory=raceFactory(), now=()=>performance.now(), manual=false }={}) {
  const rooms=new Map(), clients=new Set()
  const http=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Type','application/json')
    if(allowed(req.headers.origin))res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
    if((req.method==='GET'||req.method==='HEAD')&&['/','/health'].includes(req.url)){
      res.end('{"ok":true,"service":"pocket-formula","protocol":1}')
    }else{
      res.writeHead(404)
      res.end('{"error":"Not found"}')
    }
  })
  http.maxConnections=72
  http.headersTimeout=10000
  const pool=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:1024})
  http.on('upgrade',(req,socket,head)=>{
    socket.on('error',()=>socket.destroy())
    if(!allowed(req.headers.origin)||!['/','/ws'].includes(req.url)||clients.size>=48){
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    pool.handleUpgrade(req,socket,head,ws=>connect(ws))
  })

  function send(peer,packet) {
    if(peer?.ws.readyState===WebSocket.OPEN){
      peer.ws.send(typeof packet==='string'?packet:JSON.stringify(packet))
    }
  }
  function problem(peer,message) {
    send(peer,{type:'error',message})
    if(++peer.strikes>=6)peer.ws.close(1008,'Too many invalid requests')
  }
  function lobby(r) {
    for(const peer of r.peers)if(peer)send(peer,{
      type:'room',code:r.code,slot:peer.slot,players:r.peers[1]?2:1,
      ...r.options
    })
  }
  function finish(r,error) {
    rooms.delete(r.code)
    for(const peer of r.peers)if(peer){
      peer.room=null
      if(error)send(peer,{type:'error',message:error})
      peer.ws.close(1000,error?'Room closed':'Finished')
    }
  }
  function detach(peer) {
    if(!clients.delete(peer))return
    const r=peer.room
    if(!r)return
    r.peers[peer.slot]=null
    peer.room=null
    if(!r.peers[0]&&!r.peers[1])rooms.delete(r.code)
    else if(r.race)send(r.peers[1-peer.slot],{type:'left',slot:peer.slot})
    else if(!peer.slot)finish(r,'The host left the room.')
    else {r.options.compounds[1]=null;r.options.drivers[1]=null;lobby(r)}
  }
  function broadcast(r,ended=false) {
    const packet=JSON.stringify({type:'state',frame:r.frame,ack:r.peers.map(p=>p?.seq??-1),
      state:r.race.snapshot(),ended})
    for(const peer of r.peers)if(peer){
      // Skip obsolete snapshots on a slow link, never queue a growing backlog.
      if(peer.ws.bufferedAmount>524288)peer.ws.terminate()
      else if(ended||peer.ws.bufferedAmount<65536)send(peer,packet)
    }
    if(ended)finish(r)
  }
  function handle(peer,m,ms) {
    if(!m||typeof m!=='object'||Array.isArray(m))return problem(peer,'Expected a message object.')
    let r=peer.room
    if(m.type==='create'||m.type==='join'){
      if(r)return problem(peer,'Already in a room.')
      const {compound='medium',driver=null}=m
      if(!COMPOUNDS.includes(compound))return problem(peer,'Unknown tire compound.')
      if(driver!==null&&(!Number.isInteger(driver)||driver<0||driver>19))return problem(peer,'Unknown driver.')
      if(m.type==='create'){
        if(rooms.size>=16)return problem(peer,'All rooms are busy. Please try again soon.')
        const {laps=1,level='medium',track='spa'}=m
        if(!LAPS.includes(laps)||!LEVELS.includes(level)||!TRACKS.includes(track))return problem(peer,'Invalid race settings.')
        r={code:inviteCode(rooms),peers:[peer,null],created:ms,frame:0,
          options:{laps,level,track,compounds:[compound,null],drivers:[driver,null]}}
        rooms.set(r.code,r)
        peer.slot=0
      }else{
        const code=typeof m.code==='string'?m.code.trim().toUpperCase():''
        r=rooms.get(code)
        if(!r||r.race||r.peers[1])return problem(peer,'Room not found, full, or already racing.')
        r.peers[1]=peer
        r.options.compounds[1]=compound
        r.options.drivers[1]=driver
        peer.slot=1
      }
      peer.room=r
      return lobby(r)
    }
    if(!r)return problem(peer,'Create or join a room first.')
    if(m.type==='start'){
      if(peer.slot!==0||!r.peers[1]||r.race)return problem(peer,'The host can start once both players join.')
      try{
        r.race=factory(r.options)
        r.started=r.last=now()
        for(const p of r.peers)p.lastInput=r.started
        r.carry=0
        broadcast(r)
      }catch(e){abort(r,e)}
    }else if(m.type==='input'){
      if(!r.race)return
      const input=control(m)
      if(!input)return problem(peer,'Invalid driver input.')
      if(m.seq!==undefined&&m.seq<=peer.seq)return
      peer.input=input
      peer.seq=m.seq??peer.seq+1
      peer.lastInput=ms
    }else problem(peer,'Unsupported command.')
  }
  function connect(ws){
    const peer={ws,created:now(),seq:-1,input:neutral(),lastInput:0,alive:true,strikes:0,
      budget:100,updated:now()}
    clients.add(peer)
    ws.on('pong',()=>{peer.alive=true})
    ws.on('error',()=>ws.terminate())
    ws.on('close',()=>detach(peer))
    ws.on('message',(raw,binary)=>{
      if(ws.readyState!==WebSocket.OPEN)return
      const ms=now()
      peer.budget=Math.min(100,peer.budget+(ms-peer.updated)*.08)-1
      peer.updated=ms
      if(peer.budget<0||binary){ws.close(1008,'Invalid stream');return}
      let m
      try{m=JSON.parse(raw.toString())}catch{return problem(peer,'Invalid JSON.')}
      handle(peer,m,ms)
    })
  }
  function abort(r,e){
    console.error('Simulation stopped:',e.message)
    finish(r,'The race could not continue. Create a new room.')
  }
  function tick(){
    const ms=now()
    for(const r of rooms.values()){
      if(!r.race)continue
      if(ms-r.started>7200000){finish(r,'Race timed out.');continue}
      // 90 Hz physics, 22.5 Hz snapshots. Bound catch-up on server stalls.
      r.carry+=Math.max(0,Math.min(.25,(ms-r.last)*.001))
      r.last=ms
      if(r.carry<DT)continue
      const inputs=r.peers.map(p=>{
        if(!p)return neutral(true)
        if(ms-p.lastInput>450)return {...p.input,turn:0,throttle:0}
        return {...p.input}
      })
      const batch=Math.floor(r.frame/4)
      try{
        let ended=false
        while(r.carry>=DT&&!ended){
          r.carry-=DT
          r.race.step(DT,inputs)
          r.frame++
          ended=r.race.ended()
        }
        if(ended||batch!==Math.floor(r.frame/4))broadcast(r,ended)
      }catch(e){abort(r,e)}
    }
  }
  function heartbeat(){
    const ms=now()
    for(const r of rooms.values())if(!r.race&&ms-r.created>600000)finish(r,'Lobby expired.')
    for(const peer of clients){
      if(peer.ws.readyState!==WebSocket.OPEN)continue
      // A suspended tab may still answer ping frames while the game is frozen.
      if(!peer.alive||(!peer.room&&ms-peer.created>20000)||
          (peer.room?.race&&ms-peer.lastInput>60000)){peer.ws.terminate();continue}
      peer.alive=false
      peer.ws.ping()
    }
  }
  const sim=manual?null:setInterval(tick,10)
  const ping=manual?null:setInterval(heartbeat,10000)
  function close(){
    clearInterval(sim); clearInterval(ping)
    for(const peer of clients){peer.room=null;peer.ws.terminate()}
    rooms.clear()
    pool.close()
    return new Promise(resolve=>http.close(resolve))
  }
  return {http,tick,heartbeat,close}
}

if(require.main===module){
  const app=createRaceServer()
  app.http.listen(Number(process.env.PORT)||10000,'0.0.0.0',()=>console.log('Pocket Formula multiplayer ready'))
  process.once('SIGTERM',()=>app.close())
  process.once('SIGINT',()=>app.close())
}
module.exports={createRaceServer,raceFactory}
