'use strict'
const { createServer } = require('node:http')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { randomInt } = require('node:crypto')
const { WebSocketServer, WebSocket } = require('ws')
const Chariot = require('./chariot.cjs')
const CircusRace = require('../public/chariot/race.js')
const Roster = require('../public/roster.js')
const { createBoards, LENGTHS } = require('./boards.cjs')

const DT = 1 / 90
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const COMPOUNDS = ['soft','medium','hard']
const LEVELS = ['basic','medium','hardcore']
const LAPS = [1,3,5,10]
const CLASSIC_TRACKS = ['spa','laguna','indy','nord','talladega']
const TRACKS = Object.keys(LENGTHS)
const GRIDS = [6,12,22]
const MAX_PLAYERS = Roster.maxPlayers
const HOST = 'https://dfe-pocket-formula.onrender.com'
const allowed = origin => origin === HOST ||
  /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(origin)

function simulationSource() {
  // The browser and room host share one ordered list of simulation modules.
  // Only local, versioned scripts within this block may enter the factory.
  // The arena exports its own CommonJS module, injected below.
  const root = join(__dirname,'..','public')
  const page = readFileSync(join(root,'index.html'),'utf8')
  const block = page.split('<!-- Shared race simulation -->')[1]?.split('<!-- End shared race simulation -->')[0]
  const files = (block||'').trim().split(/\r?\n/).map(line=>{
    const file = line.trim().match(/^<script src="((?:chariot\/)?[a-z0-9-]+\.js)\?v=\d+"><\/script>$/)?.[1]
    if(!file)throw new Error('Invalid shared race script in index.html')
    return file
  })
  if(files.at(-1)!=='race.js'||!files.includes('chariot/race.js')||new Set(files).size!==files.length)
    throw new Error('Invalid shared race script order')
  return files.filter(file=>file!=='chariot/race.js')
    .map(file=>readFileSync(join(root,file),'utf8')).join('\n;\n')
}

function raceFactory() {
  const source=simulationSource()
  const factory = new Function('module','CircusRace', '"use strict";\n'+source+'\n;return onlineRace;')
  return options => factory(undefined,CircusRace)(options)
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

// The old stock flag advertises support for the larger grid. The series
// field independently identifies a garage and support for the new circuits.
function incompatible(m,track,series) {
  if(Roster.dedicated(series)&&(m.singleClass!==true||m.maxPlayers!==MAX_PLAYERS||
      m.foot!==true||m.karts!==true||m.extras!==true||m.stunts!==true))
    return 'Reload Pocket Racing to join this '+(series==='bike'?'bike':'pod')+' race.'
  if(series==='chaos'&&(m.chaos!==true||m.theft!==true||m.combat!==true||m.police!==true||m.maxPlayers!==MAX_PLAYERS||m.foot!==true||
      m.karts!==true||m.extras!==true||m.stunts!==true))
    return 'Reload Pocket Formula to join Total Chaos.'
  if(m.series===undefined&&(!CLASSIC_TRACKS.includes(track)||series!==Roster.series(track)))
    return 'Reload Pocket Formula to race this series and circuit together.'
  if(series==='stock'&&m.stock!==true)return 'Reload Pocket Formula to race '+(track==='talladega'?'at Talladega.':'stock cars.')
  if(m.type==='join'){
    if(track==='sonoma'&&m.sonoma!==true)return 'Reload Pocket Formula to race at Sonoma Raceway.'
    if(track==='nord'&&m.nord!==true)return 'Reload Pocket Formula to race at the Nürburgring.'
    if(track==='indy'&&!m.indy)return 'Reload Pocket Formula to race at Indianapolis.'
  }
}

const STUNTS = ['flip','eject','park']
const EXTRAS = [...STUNTS,'lead1','lead2','lead3','lead4','spray','rescue','medic','rocket','guitar','drums','comet']
const ACTIONS = new Set(['exit','jump','enter','throw','pickup','dash','use','flag','return','scoot','photo','ride','fun','kart',...EXTRAS])
const WEAPONS = new Set(['pistol','machine','oil','spikes','mine'])
function control(message,{foot,karts,extras,stunts,options}) {
  const chaos=options.series==='chaos'
  const { turn, throttle, seq, box=null, repair=false, engineOff=false,
    walkX=0, walkY=0, boost=false, jamHold=false, steal=false, vehicleId,
    weapon, fire=false, police=false, action=null, actionSeq=0 } = message
  if (typeof engineOff!=='boolean' || ![turn,throttle,walkX,walkY].every(v => Number.isFinite(v) && Math.abs(v)<=1) ||
      typeof police!=='boolean'||typeof fire!=='boolean'||(weapon!==undefined&&!WEAPONS.has(weapon))||
      typeof steal!=='boolean' || (chaos?
        !Number.isInteger(vehicleId)||vehicleId<0||vehicleId>=options.gridSize:
        steal||vehicleId!==undefined||fire||weapon!==undefined||police) ||
      (seq!==undefined && (!Number.isSafeInteger(seq) || seq<0)) ||
      !Number.isSafeInteger(actionSeq) || actionSeq<0 ||
      (action!==null && (!ACTIONS.has(action) || !actionSeq)) ||
      typeof jamHold!=='boolean'||(jamHold&&(!extras||!foot))||
      typeof boost!=='boolean'||(!extras&&(boost||EXTRAS.includes(action)))||
      (!stunts&&STUNTS.includes(action))||
      (!karts&&(boost||action==='fun'||action==='kart'||action==='comet')) ||
      (!foot && (walkX || walkY || action || actionSeq)) ||
      (box!==null && !COMPOUNDS.includes(box)) || typeof repair!=='boolean') return null
  // vehicleId echoes the last confirmed chassis. It only guards delayed
  // controls. The server always selects the seat and any theft target.
  return { turn, throttle, box, repair, engineOff, walkX, walkY, action, actionSeq,
    ...(extras?{boost,jamHold}:{}), ...(chaos?{steal,vehicleId,weapon,fire,police}:{}), disconnected:false }
}

// WebSockets are ordered and reliable. Send one full grid, then the nine
// rapidly moving values per car and any other fields which actually changed.
// Damage and its nested arrays retain their full authoritative precision.
function equalValue(a,b) {
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
  if(Array.isArray(a)){
    if(a.length!==b.length)return false
    for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false
  }else{
    for(const key in a)if(!equalValue(a[key],b[key]))return false
    for(const key in b)if(!(key in a))return false
  }
  return true
}
const MOTION=new Set(['id','s','t','v','u','yaw','steer','pedal','impact','place'])
function changes(state,previous) {
  const rows=state.cars.map((c,i)=>{
    const old=previous.cars[i]
    const row=[c.s,c.t,c.v,c.u,c.yaw,c.steer,c.pedal,c.impact,c.place]
    let updates
    for(const key in c)if(!MOTION.has(key)&&!equalValue(c[key],old[key])){
      if(!updates)updates={}
      updates[key]=c[key]
    }
    if(updates)row.push(updates)
    return row
  })
  return {clock:state.clock,count:state.count,caution:state.caution,rows}
}

// Each process owns its rooms. Run one instance; a cold start opens a new
// set of rooms. A guest can replace a lobby seat, never a car in a live race.
function createRaceServer({ factory=raceFactory(), now=()=>performance.now(), manual=false, boards }={}) {
  const rooms=new Map(), clients=new Set()
  const records=createBoards(boards)
  const http=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Type','application/json')
    if(allowed(req.headers.origin))res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
    if(req.url==='/records'||req.url.startsWith('/records?')){
      records(req,res,allowed).catch(()=>res.destroy())
    }else if((req.method==='GET'||req.method==='HEAD')&&['/','/health'].includes(req.url)){
      res.end('{"ok":true,"service":"pocket-formula","protocol":2}')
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
    if(!allowed(req.headers.origin)||!['/','/ws','/chariot'].includes(req.url)||clients.size>=48){
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    pool.handleUpgrade(req,socket,head,ws=>connect(ws,req.url==='/chariot'))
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
    const players=r.peers.length
    // Only occupied seats count toward the active car budget. These IDs
    // and the grid size stay fixed once the lobby launches.
    if(r.options.noAI)r.options.gridSize=players
    const room={type:'room',code:r.code,karts:r.karts,extras:r.extras,solos:r.extras,recovery:r.extras,stunts:r.stunts,players,maxPlayers:r.maxPlayers,
      foot:r.foot,crew:r.foot,...(r.options.series==='chaos'?{chaos:true,theft:true,combat:true,police:true}:{}),...r.options}
    // Cached two-seat clients expect a vacant guest in the initial packet.
    if(r.maxPlayers===2&&players===1){
      room.drivers=[...room.drivers,null]
      room.compounds=[...room.compounds,null]
    }
    for(const peer of r.peers)send(peer,{...room,slot:peer.slot})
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
    if(r.chariot)return Chariot.detach(r,peer.slot,rooms,send,finish)
    if(!r.peers.some(Boolean))rooms.delete(r.code)
    else if(r.race){
      // Slots index controls and acknowledgements for the entire race.
      for(const p of r.peers)if(p)send(p,{type:'left',slot:peer.slot})
    }
    else if(!peer.slot)finish(r,'The host left the room.')
    else {
      for(const list of [r.peers,r.options.compounds,r.options.drivers])list.splice(peer.slot,1)
      r.peers.forEach((p,i)=>{p.slot=i})
      lobby(r)
    }
  }
  function broadcast(r,ended=false) {
    const header={type:'state',frame:r.frame,ack:r.peers.map(p=>p?.seq??-1),ended}
    if(r.chariot)header.actions=r.peers.map(p=>p?.actionAck??0)
    const packet=r.chariot?r.race.packet():{state:r.race.snapshot()}
    const state=packet.state
    let delta,full
    for(const peer of r.peers)if(peer){
      // Never build a backlog. Resume a slow link with a fresh full snapshot
      // so it cannot miss a lost wheel, a pit order or the finish flag.
      if(peer.ws.bufferedAmount>524288){peer.ws.terminate();continue}
      if(!ended&&peer.ws.bufferedAmount>=32768){peer.resync=true;continue}
      if(peer.compact&&r.previous&&!peer.resync&&!ended){
        delta??=JSON.stringify({...header,state:changes(state,r.previous)})
        send(peer,delta)
      }else{
        full??=JSON.stringify({...header,...packet})
        send(peer,full)
      }
      peer.resync=false
    }
    r.previous=state
    if(ended)finish(r)
  }
  function handle(peer,m,ms) {
    if(!m||typeof m!=='object'||Array.isArray(m))return problem(peer,'Expected a message object.')
    let r=peer.room
    if(m.type==='create'||m.type==='join'){
      if(r)return problem(peer,'Already in a room.')
      if(peer.chariot){
        const room=Chariot.open(peer,m,ms,rooms,inviteCode,problem)
        if(room)Chariot.lobby(room,send)
        return
      }
      // The previous client has six fixed car slots and different driver IDs.
      if(m.wire!==2)return problem(peer,'Reload Pocket Formula to join the new grid.')
      // Clients without multiplayer capacity support only simulate two
      // human cars. Keep their rooms separate even before a third joins.
      const {maxPlayers=2}=m
      if(maxPlayers!==2&&maxPlayers!==MAX_PLAYERS)return problem(peer,'Invalid room capacity.')
      if(m.series!==undefined&&!Roster.seriesIds.includes(m.series))return problem(peer,'Unknown racing series.')
      const {compound='medium',driver=null,foot=false}=m
      const karts=foot&&m.karts===true,extras=m.extras===true,stunts=karts&&extras&&m.stunts===true
      if(typeof foot!=='boolean')return problem(peer,'Invalid room settings.')
      if(!COMPOUNDS.includes(compound))return problem(peer,'Unknown tire compound.')
      if(m.type==='create'){
        if(m.noAI!==undefined&&typeof m.noAI!=='boolean')return problem(peer,'Invalid AI setting.')
        if(m.noAI&&m.extras!==true)return problem(peer,'Reload Pocket Formula to race without AI.')
        if(m.footStart!==undefined&&(typeof m.footStart!=='boolean'||m.footStart&&!foot))
          return problem(peer,'Invalid on-foot start.')
        if(rooms.size>=16)return problem(peer,'All rooms are busy. Please try again soon.')
        const {laps=1,level='medium',track='spa',series=Roster.series(track),gridSize=series==='stock'?33:series==='formula'?22:12}=m
        if(!LAPS.includes(laps)||!LEVELS.includes(level)||!TRACKS.includes(track))return problem(peer,'Invalid race settings.')
        const error=incompatible(m,track,series)
        if(error)return problem(peer,error)
        if(series==='stock'?gridSize!==33:!GRIDS.includes(gridSize))return problem(peer,'Invalid race settings.')
        if(driver!==null&&!Roster.valid(driver,track,series))return problem(peer,'Unknown driver.')
        r={code:inviteCode(rooms),peers:[peer],maxPlayers,created:ms,frame:0,foot,karts,extras,stunts,
          options:{laps,level,track,series,gridSize,...(m.noAI?{noAI:true}:{}),
            ...(m.footStart?{footStart:true}:{}),compounds:[Roster.dedicated(series)?'medium':compound],drivers:[series==='chaos'?driver??0:driver]}}
        rooms.set(r.code,r)
        peer.slot=0
      }else{
        const code=typeof m.code==='string'?m.code.trim().toUpperCase():''
        r=rooms.get(code)
        if(!r||r.chariot||r.race)return problem(peer,'Room not found or already racing.')
        if(r.peers.length>=r.maxPlayers)return problem(peer,'Room full. All '+r.maxPlayers+' seats are taken.')
        if(maxPlayers!==r.maxPlayers)return problem(peer,maxPlayers===2?
          'Reload Pocket Formula to join a four-player room.':'Ask the host to reload Pocket Formula and create a new room.')
        const {track,series}=r.options
        const error=incompatible(m,track,series)
        if(error)return problem(peer,error)
        // Do not put an invisible runner on an older driver's track.
        if(foot!==r.foot)return problem(peer,foot?'Ask the host to reload Pocket Formula and create a new room.':
          'Reload Pocket Formula to join a room with on-foot drivers.')
        if(extras!==r.extras||karts!==r.karts||stunts!==r.stunts)
          return problem(peer,'All drivers need the same build. Reload the games and create a fresh room.')
        // Guests may follow an invite while their other garage is active.
        // Never interpret a stock car ID as the same-numbered Formula seat.
        const switchSeries=Roster.series(m.track??track,m.series)!==series
        // New clients provide one setup per garage. Retain the original
        // two-garage handoff when an older client joins a regular race.
        const other=m.garages?.[series]
        const seat=!switchSeries?driver:other?other.driver??null:series==='chaos'?null:m.otherDriver??null
        const tire=switchSeries?(other?.compound??m.otherCompound??compound):compound
        if(seat!==null&&!Roster.valid(seat,track,series))return problem(peer,'Unknown driver.')
        if(!COMPOUNDS.includes(tire))return problem(peer,'Unknown tire compound.')
        peer.slot=r.peers.length
        r.peers.push(peer)
        r.options.compounds.push(Roster.dedicated(series)?'medium':tire)
        r.options.drivers.push(series==='chaos'?seat??0:seat)
      }
      peer.compact=m.compact===true
      peer.room=r
      return lobby(r)
    }
    if(!r)return problem(peer,'Create or join a room first.')
    if(m.type==='ride'&&!r.chariot&&r.options.series==='chaos'){
      // A simultaneous start wins over a late selection. Never rewrite a
      // running race, or trust a slot supplied by the selecting player.
      if(r.race)return
      if(!Roster.valid(m.driver,r.options.track,'chaos'))return problem(peer,'Unknown Total Chaos ride.')
      r.options.drivers[peer.slot]=m.driver
      return lobby(r)
    }
    if(m.type==='start'){
      if(!peer.slot&&!r.race&&r.peers.length<2&&(r.chariot||r.maxPlayers===MAX_PLAYERS))
        return send(peer,{type:'error',retry:true,message:'Wait for at least one more driver.'})
      if(peer.slot!==0||r.peers.length<2||r.race)return problem(peer,'The host can start with at least two drivers.')
      // Account for every simulated car, including 33-car stock grids.
      let seats=r.options.gridSize
      for(const other of rooms.values())if(other.race)seats+=other.options.gridSize
      if(seats>88)return send(peer,{type:'error',retry:true,message:'The race server is busy. Please try again shortly.'})
      try{
        if(r.maxPlayers===MAX_PLAYERS)r.options.players=r.peers.length
        r.race=r.chariot?Chariot.race(r.options):factory(r.options)
        r.started=r.last=now()
        for(const p of r.peers)p.lastInput=r.started
        r.carry=0
        broadcast(r)
      }catch(e){abort(r,e)}
    }else if(m.type==='input'){
      if(!r.race)return
      if(r.chariot)return Chariot.input(peer,m,ms,problem)
      const input=control(m,r)
      if(!input)return problem(peer,'Invalid driver input.')
      if(m.seq!==undefined&&m.seq<=peer.seq)return
      peer.input=input
      peer.seq=m.seq??peer.seq+1
      peer.lastInput=ms
    }else problem(peer,'Unsupported command.')
  }
  function connect(ws,chariot){
    const peer={ws,chariot,created:now(),seq:-1,input:neutral(),lastInput:0,alive:true,strikes:0,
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
      const inputs=r.chariot?r.peers:r.peers.map(p=>{
        if(!p)return neutral(true)
        if(ms-p.lastInput>450)return {...p.input,turn:0,throttle:0,walkX:0,walkY:0,boost:false,jamHold:false,steal:false,fire:false,police:false,action:null,actionSeq:0}
        return {...p.input}
      })
      const batch=Math.floor(r.frame/4)
      try{
        let ended=false
        while(r.carry>=DT&&!ended){
          r.carry-=DT
          r.race.step(DT,inputs,ms)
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
module.exports={createRaceServer,raceFactory,simulationSource,
  actions:[...ACTIONS],weapons:[...WEAPONS]}
