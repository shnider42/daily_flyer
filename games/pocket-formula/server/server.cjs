'use strict'
const { createServer } = require('node:http')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { randomInt } = require('node:crypto')
const { WebSocketServer, WebSocket } = require('ws')
const Chariot = require('./chariot.cjs')
const CircusRace = require('../public/chariot/race.js')
const Roster = require('../public/roster.js')
const Meeting=require('../public/meeting.js')
const {createFeats}=require('./feats.cjs')
const { createBoards, LENGTHS } = require('./boards.cjs')

const DT = 1 / 90
const HOLD_MS = 120000
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const Strategy = require('../public/strategy.js')
const seatCar=(series,id)=>series==='chaos'?Roster.chaosEntries[id??0]:{kind:series}
const startingTire=(car,choice)=>choice===undefined?(car.kind==='rally'?'rally':'medium'):choice
const LEVELS = ['basic','medium','hardcore']
const LAPS = [1,3,5,10]
const CLASSIC_TRACKS = ['spa','laguna','indy','nord','talladega']
// Point-to-point times are separate from the circuit record boards.
const validTrack = track=>typeof track==='string'&&(Object.hasOwn(LENGTHS,track)||Meeting.isStage(track))
const stageReady = r=>r.options.series==='rally'&&r.meeting&&r.peers.every(p=>!p||p.stages)
const NEW_TRACKS = new Set(['isleman','lemans','mugello','canyon','foundry'])
const MOTOR_TRACKS = new Set(['endurance','mesa','forest'])
const fixedTires=series=>Roster.dedicated(series)&&!Roster.motorsport(series)
const validPod = id=>Roster.pods.some(spec=>spec.id===id)
const podGrid = series=>series==='chaos'||series==='pod'
const validTuner = id=>Roster.tuners.some(spec=>spec.id===id)
const tunerGrid = series=>series==='chaos'||series==='tuner'
const validLegend = id=>id===''||typeof id==='string'&&!!Roster.legend(id)
const legendGrid = series=>series==='chaos'||series==='stock'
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
  if(Meeting.isStage(track)){
    if(series!=='rally')return 'Select Rally to race a timed stage.'
    if(m.stages!==true||m.meeting!==true)return 'Reload Pocket Racing for timed rally stages.'
  }
  if((MOTOR_TRACKS.has(track)||Roster.motorsport(series)||series==='chaos')&&m.motors!==true)
    return 'Reload Pocket Racing for the expanded grid and terrain.'
  if((NEW_TRACKS.has(track)||series==='chariot')&&m.worlds!==true)
    return 'Reload Pocket Racing for the new circuits and classes.'
  if(Roster.dedicated(series)&&(m.singleClass!==true||m.maxPlayers!==MAX_PLAYERS||
      m.foot!==true||m.karts!==true||m.extras!==true||m.stunts!==true))
    return 'Reload Pocket Racing to join this '+series+' race.'
  // A tuner can appear on an AI grid or be stolen even if no player
  // picked one. A model preference identifies builds that can render it.
  if(tunerGrid(series)&&m.tuner===undefined)return 'Reload Pocket Racing for Tuners.'
  // A stolen rally car can put a new compound on any driver's HUD.
  if((tunerGrid(series)||series==='rally')&&m.drift!==true)return 'Reload Pocket Racing for rally tires and handbrakes.'
  if(series==='chaos'&&(m.chaos!==true||m.theft!==true||m.combat!==true||m.police!==true||m.helicopter!==true||m.football!==true||m.maxPlayers!==MAX_PLAYERS||m.foot!==true||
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

const STUNTS = ['flip','eject','park','invade','chute']
const TRACKSIDE=['towTruck','safetyCar','ambulance','fireEngine','cruiser','helicopter','bicycle','fleetUse','marshal','pitCrew','commentator','rolePrev','roleNext','roleUse','offDuty']
const FOOTBALL=['football','five','snap','receiver']
const EXTRAS = ['ritmo',...FOOTBALL,...STUNTS,...TRACKSIDE,'lead1','lead2','lead3','lead4','spray','rescue','medic','rocket','guitar','drums','comet']
const ACTIONS = new Set(['exit','jump','enter','throw','pickup','dash','use','flag','return','scoot','photo','ride','fun','kart',...EXTRAS])
const WEAPONS = new Set(['pistol','machine','oil','spikes','mine'])
function control(message,{foot,karts,extras,stunts,options},car) {
  const chaos=options.series==='chaos'
  const { turn, throttle, handbrake=false, seq, box=null, repair=false, service=false, engineOff=false,
    walkX=0, walkY=0, boost=false, jet=false, pitchAxis=0, jamHold=false, steal=false, vehicleId,
    transmission, shift=0, shiftSeq=0, clutch=false, shiftClutch=false,
    weapon, fire=false, police=false, action=null, actionSeq=0 } = message
  // Only the requested mode and control edges cross the wire. Gear,
  // engine speed, shift quality and traction come from the simulation.
  if((transmission!==undefined&&!['auto','sequential','clutch'].includes(transmission))||
      !Number.isSafeInteger(shiftSeq)||shiftSeq<0||![-1,0,1].includes(shift)||
      typeof clutch!=='boolean'||typeof shiftClutch!=='boolean'||(shift&&!shiftSeq)||
      (!transmission&&(shift||shiftSeq||clutch||shiftClutch)))return null
  if (typeof handbrake!=='boolean'||typeof engineOff!=='boolean' || ![turn,throttle,walkX,walkY,pitchAxis].every(v => Number.isFinite(v) && Math.abs(v)<=1) ||
      typeof police!=='boolean'||typeof fire!=='boolean'||(weapon!==undefined&&!WEAPONS.has(weapon))||
      typeof steal!=='boolean' || (chaos?
        !Number.isInteger(vehicleId)||vehicleId<0||vehicleId>=options.gridSize:
        steal||vehicleId!==undefined||fire||weapon!==undefined||police) ||
      (seq!==undefined && (!Number.isSafeInteger(seq) || seq<0)) ||
      !Number.isSafeInteger(actionSeq) || actionSeq<0 ||
      (action!==null && (!ACTIONS.has(action) || !actionSeq)) ||
      typeof jamHold!=='boolean'||(jamHold&&(!extras||!foot))||
      typeof jet!=='boolean'||((jet||pitchAxis)&&(!stunts||!foot||!karts||!extras))||
      typeof boost!=='boolean'||(!extras&&(boost||EXTRAS.includes(action)))||
      (!stunts&&STUNTS.includes(action))||
      (!chaos&&(action==='ritmo'||FOOTBALL.includes(action)||action==='invade'||action==='cruiser'||action==='helicopter'))||
      (Meeting.isStage(options.track)&&(box||repair||action||walkX||walkY||boost||jet||pitchAxis||jamHold))||
      (options.activities===false&&action&&!['commentator','roleNext','rolePrev','roleUse','offDuty'].includes(action))||
      (!karts&&(boost||action==='fun'||action==='kart'||action==='comet'||action==='helicopter')) ||
      (!foot && (walkX || walkY || action || actionSeq)) ||
      typeof service!=='boolean'||(service&&!box)||
      (box!==null && !Strategy.available(car,box)) || typeof repair!=='boolean') return null
  // vehicleId echoes the last confirmed chassis. It only guards delayed
  // controls. The server always selects the seat and any theft target.
  return { turn, throttle, box, repair, engineOff, walkX, walkY, action, actionSeq,
    ...(handbrake?{handbrake}:{}), ...(service?{service}:{}),
    ...(transmission?{transmission,shift,shiftSeq,clutch,shiftClutch}:{}),
    ...(extras?{boost,jamHold}:{}), ...(stunts?{jet,pitchAxis}:{}), ...(chaos?{steal,vehicleId,weapon,fire,police}:{}), disconnected:false }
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
      // Usually only the rev counter moves. Do not resend the selected
      // mode, gear count, serial and coaching text at 22.5 Hz per seat.
      if(key==='trans'&&old.trans&&c.trans){
        const patch=updates.trans={}
        for(const field in c.trans)if(old.trans[field]!==c.trans[field])patch[field]=c.trans[field]
      }else updates[key]=c[key]
    }
    // On landing, brake release or switching chassis a field can disappear
    // completely. A compact baseline still needs an explicit reset.
    for(const key of ['trans','moto','jumpZ','jumpPitch','handbrake','slipAngle'])if(old[key]!=null&&c[key]==null){
      updates??={}
      updates[key]=key==='trans'||key==='moto'?null:key==='handbrake'?false:0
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
  const feats=createFeats(boards)
  const http=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Type','application/json')
    if(allowed(req.headers.origin))res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
    if(req.url==='/feats'||req.url.startsWith('/feats?')){
      feats(req,res,allowed).catch(()=>res.destroy())
      return
    }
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
    send(peer,{type:'error',message,...(peer.room?.persistent?{retry:true}:{})})
    if(++peer.strikes>=6)peer.ws.close(1008,'Too many invalid requests')
  }

  // A code identifies the group. The separate random session identifies a
  // particular seat and never appears in a roster, an invite or a snapshot.
  const sessions=new Map()
  const online=p=>!!p&&!p.awayUntil
  const active=p=>online(p)&&!p.waiting
  const slots=(r,match)=>r.peers.flatMap((p,i)=>match(p)?[i]:[])
  function presence(r) {
    return {host:r.host?.slot??-1,round:r.round,
      away:slots(r,p=>p?.awayUntil),gone:slots(r,p=>!p),waiting:slots(r,p=>p?.waiting)}
  }
  function register(peer,m,r) {
    if(m.session){
      if(!r.persistent){
        r.persistent=true
        r.host=peer
        r.round=0
        r.queue=new Map()
        r.configuredGridSize=r.options.gridSize
      }
      peer.session=m.session
      sessions.set(peer.session,peer)
      return changed(r)
    }
    lobby(r)
  }
  function lobby(r,only) {
    const status=r.persistent?presence(r):null
    function deliver(p,packet){
      if(!online(p)||only&&p!==only)return
      if(status)Object.assign(packet,status,{persistent:true,phase:p.waiting?'waiting':r.race?'race':'lobby',
        configuredGridSize:r.configuredGridSize})
      send(p,packet)
    }
    if(r.chariot)return Chariot.lobby(r,deliver)
    const players=r.peers.length
    // Only occupied seats count toward the active car budget. These IDs
    // and the grid size stay fixed once the lobby launches.
    if(r.options.noAI)r.options.gridSize=players
    const cup=r.calendar?{stage:r.stage,calendar:r.calendar,points:r.peers.map(p=>p?.points||0)}:null
    const room={...(cup?{cup}:{}),...(r.meeting?{meeting:true}:{}),type:'room',code:r.code,motors:true,drift:true,...(r.worlds?{worlds:true}:{}),karts:r.karts,extras:r.extras,solos:r.extras,recovery:r.extras,stunts:r.stunts,players,maxPlayers:r.maxPlayers,
      foot:r.foot,crew:r.foot,...(stageReady(r)?{stages:true}:{}),...(r.options.series==='chaos'?{chaos:true,theft:true,combat:true,police:true,helicopter:true,football:true}:{}),...r.options}
    // Cached two-seat clients expect a vacant guest in the initial packet.
    if(r.maxPlayers===2&&players===1){
      room.drivers=[...room.drivers,null]
      room.compounds=[...room.compounds,null]
    }
    for(const peer of r.peers)if(peer)deliver(peer,{...room,slot:peer.slot})
  }
  function clearInput(p,ms,reset=false) {
    p.seq=-1
    p.lastInput=ms
    p.input=reset?neutral():{...neutral(),engineOff:!!p.input.engineOff,box:p.input.service?null:p.input.box,repair:p.input.repair,
      ...(p.input.transmission?{transmission:p.input.transmission}:{})}
    if(p.chariot){
      p.pulses=[]
      if(reset)p.actionAck=0
      p.queued=p.actionAck
    }
  }
  function release(p) {
    const r=p.room
    sessions.delete(p.session)
    r.peers[p.slot]=null
    p.room=null
  }
  // Keep human IDs fixed during a heat. Compact the matching setup arrays
  // only in the lobby, after any final results have been delivered.
  function seatLists(r) {
    const o=r.options
    return r.chariot?[o.teams]:[o.compounds,o.drivers,o.pods,o.tuners,o.legends].filter(Boolean)
  }
  function compact(r) {
    const lists=seatLists(r)
    for(let i=r.peers.length-1;i>=0;i--)if(!r.peers[i]){
      for(const list of lists)list.splice(i,1)
      r.peers.splice(i,1)
    }
    r.peers.forEach((p,i)=>{p.slot=i})
  }
  function resetLobby(r){
    r.race=r.previous=null
    r.frame=0
    delete r.options.players
    for(const p of r.peers)if(p){
      p.waiting=false
      clearInput(p,now(),true)
    }
    if(r.peers.some(Boolean))changed(r)
    else {compact(r);r.expiry=Infinity}
    // Open the lobby to newcomers only after the final state goes to its
    // original slots. Run normal admission again, including capacity checks.
    for(const [peer,request] of r.queue){
      unqueue(peer)
      if(peer.ws.readyState===WebSocket.OPEN)handle(peer,request,now())
    }
    if(!r.peers.length)rooms.delete(r.code)
  }
  function unqueue(peer){
    peer.pendingRoom?.queue.delete(peer)
    peer.pendingRoom=null
  }
  function queue(peer,r,request){
    for(const [prev,other] of r.queue)if(other.session===request.session){
      unqueue(prev)
      send(prev,{type:'replaced'})
      prev.ws.close(4001,'Seat resumed')
    }
    peer.pendingRoom=r
    r.queue.set(peer,request)
    send(peer,{type:'queued',code:r.code})
  }
  function changed(r,resumed) {
    if(!r.peers.some(Boolean)){
      if(r.queue.size)return resetLobby(r)
      rooms.delete(r.code)
      return
    }
    if(!r.host?.room||!online(r.host))r.host=r.peers.find(online)
    r.expiry=Math.min(...r.peers.map(p=>p?.awayUntil||Infinity))
    if(!r.race){compact(r);return lobby(r)}
    if(!r.peers.some(p=>p&&!p.waiting))return resetLobby(r)
    const update={type:'presence',...presence(r)}
    for(const p of r.peers)if(online(p)){
      if(p===resumed||p.waiting)lobby(r,p)
      else send(p,update)
    }
  }
  function expire(r,ms) {
    if(!r.persistent||ms<r.expiry)return
    for(const p of r.peers)if(p?.awayUntil<=ms)release(p)
    changed(r)
  }
  function resume(peer,m,old,code,ms) {
    if(!old||old.chariot!==peer.chariot||m.type!=='create'&&old.room.code!==code)
      return problem(peer,'Seat unavailable. Join with the same code when the lobby is open.')
    const r=old.room
    if(!r.peers.some(active))r.last=ms
    // Transfer only seat state. Disconnect callbacks from a half-open socket
    // must never remove the new owner or replay the previous controls.
    Object.assign(peer,{session:old.session,room:r,slot:old.slot,waiting:old.waiting,
      points:old.points,actionAck:old.actionAck,compact:old.compact,stages:old.stages,input:old.input})
    clearInput(peer,ms)
    old.room=null
    r.peers[peer.slot]=peer
    if(r.host===old)r.host=peer
    sessions.set(peer.session,peer)
    send(old,{type:'replaced'})
    old.ws.close(4001,'Seat resumed')
    changed(r,peer)
    if(r.race&&!peer.waiting){
      try{
        const packet=r.chariot?r.race.packet(false):{state:r.race.snapshot()}
        send(peer,{...stateHeader(r,false),...packet,seatTransmission:peer.input?.transmission})
        peer.resync=true
      }catch(e){abort(r,e)}
    }
  }
  function meeting(r,m){
    if(!r.meeting)return
    const o=r.options
    Object.assign(o,Meeting.rules({...o,event:m.event,rules:m.rules,activities:m.activities}))
    r.calendar=o.event==='championship'?Meeting.calendar(o.track):null
    r.stage=0
    for(const p of r.peers)if(p)p.points=0
  }
  function setup(peer,m,r) {
    if(peer!==r.host||r.race)return problem(peer,'Only the host can change the lobby settings.')
    const o=r.options
    const {laps,footStart=false}=m
    if(typeof footStart!=='boolean'||footStart&&!r.foot&&!r.chariot)return problem(peer,'Invalid on-foot start.')
    if(r.chariot){
      if(!Chariot.validSettings(m))return problem(peer,'Invalid chariot race settings.')
      Object.assign(o,{laps,footStart,difficulty:m.difficulty})
    }else{
      const {track,level,noAI=false,gridSize=r.configuredGridSize}=m
      if(!LAPS.includes(laps)||!LEVELS.includes(level)||!validTrack(track)||
         typeof noAI!=='boolean'||noAI&&!r.extras||(o.series==='stock'?gridSize!==33:!GRIDS.includes(gridSize)))
        return problem(peer,'Invalid race settings.')
      if(MOTOR_TRACKS.has(track)&&!r.motors)return problem(peer,'Reload the game for the new terrain.')
      if(NEW_TRACKS.has(track)&&!r.worlds)return problem(peer,'Reload the game for the new tracks.')
      if(Meeting.isStage(track)){
        if(o.series!=='rally')return problem(peer,'Select Rally to race a timed stage.')
        if(!stageReady(r))return problem(peer,'All drivers must reload for timed rally stages.')
      }
      r.configuredGridSize=gridSize
      Object.assign(o,{track,level,laps,footStart,noAI,gridSize})
      meeting(r,m)
    }
    lobby(r)
  }
  function finish(r,error) {
    rooms.delete(r.code)
    for(const peer of r.queue?.keys()||[]){
      unqueue(peer)
      send(peer,{type:'error',message:error||'Room closed.'})
      peer.ws.close(1000,'Room closed')
    }
    for(const peer of r.peers)if(peer){
      if(peer.session)sessions.delete(peer.session)
      peer.room=null
      if(error)send(peer,{type:'error',message:error})
      peer.ws.close(1000,error?'Room closed':'Finished')
    }
  }
  function detach(peer) {
    if(!clients.delete(peer))return
    unqueue(peer)
    const r=peer.room
    if(!r)return
    if(r.persistent){
      const ms=now()
      peer.awayUntil=ms+HOLD_MS
      clearInput(peer,ms)
      return changed(r)
    }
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
      for(const list of [r.peers,...seatLists(r)])list.splice(peer.slot,1)
      r.peers.forEach((p,i)=>{p.slot=i})
      lobby(r)
    }
  }
  function stateHeader(r,ended) {
    const header={type:'state',frame:r.frame,ack:r.peers.map(p=>p?.seq??-1),ended}
    if(r.chariot)header.actions=r.peers.map(p=>p?.actionAck??0)
    if(r.persistent)header.round=r.round
    return header
  }
  function broadcast(r,ended=false) {
    const header=stateHeader(r,ended)
    const packet=r.chariot?r.race.packet():{state:r.race.snapshot()}
    const state=packet.state
    let delta,full
    for(const peer of r.peers)if(active(peer)){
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
    if(ended&&r.calendar){
      for(const p of r.peers)if(p){
        const c=state.cars.at(-1-p.slot)
        p.points=(p.points||0)+Meeting.points(c.place,c.finished&&!c.d.out)
      }
      r.stage++
      r.options.track=r.calendar[r.stage%r.calendar.length]
    }
    if(ended)r.persistent?resetLobby(r):finish(r)
  }
  function handle(peer,m,ms) {
    if(!m||typeof m!=='object'||Array.isArray(m))return problem(peer,'Expected a message object.')
    let r=peer.room
    if(m.type==='ping')return send(peer,{type:'pong'})
    if(peer.pendingRoom){
      if(m.type!=='leave')return problem(peer,'Waiting for this race to finish.')
      unqueue(peer)
      return peer.ws.close(1000,'Cancelled')
    }
    if(m.type==='create'||m.type==='join'||m.type==='resume'){
      if(r)return problem(peer,'Already in a room.')
      if(m.session!==undefined&&(typeof m.session!=='string'||!/^[a-f0-9]{64}$/.test(m.session)))
        return problem(peer,'Invalid seat. Reload the game.')
      const code=typeof m.code==='string'?m.code.trim().toUpperCase():''
      const prior=sessions.get(m.session)
      if(prior)expire(prior.room,ms)
      if(m.type==='resume'||prior)return resume(peer,m,sessions.get(m.session),code,ms)
      if(m.type==='join'){
        const target=rooms.get(code)
        if(target)expire(target,ms)
        if(!rooms.has(code))return problem(peer,'Room not found. Check your code or ask the host for a new invite.')
        if(!!target.persistent!==!!m.session)return problem(peer,'Different game versions. Reload the games to play together.')
        if(target.persistent&&target.race){
          if(!!target.chariot!==peer.chariot)return problem(peer,'Open the invite link to join the correct game.')
          if(m.wait===true)return queue(peer,target,m)
          return problem(peer,'Race in progress. Return in your original tab or join with this code after the race.')
        }
      }
      if(peer.chariot){
        const room=Chariot.open(peer,m,ms,rooms,inviteCode,problem)
        if(room)register(peer,m,room)
        return
      }
      // The previous client has six fixed car slots and different driver IDs.
      if(m.wire!==2)return problem(peer,'Reload Pocket Formula to join the new grid.')
      // Clients without multiplayer capacity support only simulate two
      // human cars. Keep their rooms separate even before a third joins.
      const {maxPlayers=2}=m
      if(maxPlayers!==2&&maxPlayers!==MAX_PLAYERS)return problem(peer,'Invalid room capacity.')
      if(m.series!==undefined&&!Roster.seriesIds.includes(m.series))return problem(peer,'Unknown racing series.')
      const {compound,driver=null,foot=false,pod='vector',tuner,legend}=m
      if(!validPod(pod))return problem(peer,'Unknown pod model.')
      if(tuner!==undefined&&!validTuner(tuner))return problem(peer,'Unknown tuner model.')
      if(legend!==undefined&&!validLegend(legend))return problem(peer,'Unknown stock livery.')
      const karts=foot&&m.karts===true,extras=m.extras===true,stunts=karts&&extras&&m.stunts===true
      if(typeof foot!=='boolean')return problem(peer,'Invalid room settings.')
      if(compound!==undefined&&(typeof compound!=='string'||!Object.hasOwn(Strategy.compounds,compound)))return problem(peer,'Unknown tire compound.')
      if(m.type==='create'){
        if(m.noAI!==undefined&&typeof m.noAI!=='boolean')return problem(peer,'Invalid AI setting.')
        if(m.noAI&&m.extras!==true)return problem(peer,'Reload Pocket Formula to race without AI.')
        if(m.footStart!==undefined&&(typeof m.footStart!=='boolean'||m.footStart&&!foot))
          return problem(peer,'Invalid on-foot start.')
        if(rooms.size>=16)return problem(peer,'All rooms are busy. Please try again soon.')
        const {laps=1,level='medium',track='spa',series=Roster.series(track),gridSize=series==='stock'?33:series==='formula'?22:12}=m
        if(!LAPS.includes(laps)||!LEVELS.includes(level)||!validTrack(track))return problem(peer,'Invalid race settings.')
        const error=incompatible(m,track,series)
        if(error)return problem(peer,error)
        if(series==='stock'?gridSize!==33:!GRIDS.includes(gridSize))return problem(peer,'Invalid race settings.')
        if(driver!==null&&!Roster.valid(driver,track,series))return problem(peer,'Unknown driver.')
        const car=seatCar(series,driver),tire=startingTire(car,compound)
        if(!Strategy.available(car,tire))return problem(peer,'Unknown tire compound.')
        r={meeting:m.meeting===true,motors:m.motors===true,worlds:m.worlds===true,code:inviteCode(rooms),peers:[peer],maxPlayers,created:ms,frame:0,foot,karts,extras,stunts,
          options:{laps,level,track,series,gridSize,...(podGrid(series)?{pods:[pod]}:{}),
            ...(legendGrid(series)&&legend!==undefined?{legends:[legend]}:{}),
            ...(tunerGrid(series)?{tuners:[tuner]}:{}),...(m.noAI?{noAI:true}:{}),
            ...(m.footStart?{footStart:true}:{}),compounds:[fixedTires(series)?'medium':tire],drivers:[series==='chaos'?driver??0:driver]}}
        meeting(r,m)
        rooms.set(r.code,r)
        peer.slot=0
      }else{
        r=rooms.get(code)
        if(!r||r.chariot||r.race)return problem(peer,'Room not found or already racing.')
        if(r.peers.length>=r.maxPlayers)return problem(peer,'Room full. All '+r.maxPlayers+' seats are taken.')
        if(maxPlayers!==r.maxPlayers)return problem(peer,maxPlayers===2?
          'Reload Pocket Formula to join a four-player room.':'Ask the host to reload Pocket Formula and create a new room.')
        const {track,series}=r.options
        if(r.motors&&m.motors!==true)return problem(peer,'Reload Pocket Racing to join the expanded grid.')
        if(r.meeting&&m.meeting!==true)return problem(peer,'Reload Pocket Racing to join this event.')
        if(r.worlds&&m.worlds!==true)return problem(peer,'Reload Pocket Racing to join the updated room.')
        const error=incompatible(m,track,series)
        if(error)return problem(peer,error)
        // The grid includes historic race numbers. Both builds must agree
        // on them, even if the first driver picks a livery after joining.
        if(legendGrid(series)&&!!r.options.legends!==(legend!==undefined))
          return problem(peer,'Reload Pocket Racing on both devices for historic stock cars.')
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
        if(seat!==null&&!Roster.valid(seat,track,series))return problem(peer,'Unknown driver.')
        const car=seatCar(series,seat)
        // A guest following an invite may have the Rally garage open.
        // Use the target garage's tires, never its source-only compound.
        const fallback=compound==='rally'?undefined:compound
        const tire=startingTire(car,switchSeries?(other?.compound??m.otherCompound??fallback):compound)
        if(!Strategy.available(car,tire))return problem(peer,'Unknown tire compound.')
        peer.slot=r.peers.length
        r.peers.push(peer)
        r.options.compounds.push(fixedTires(series)?'medium':tire)
        if(r.options.pods)r.options.pods.push(pod)
        if(r.options.tuners)r.options.tuners.push(tuner)
        if(r.options.legends)r.options.legends.push(legend)
        r.options.drivers.push(series==='chaos'?seat??0:seat)
      }
      peer.compact=m.compact===true
      peer.stages=m.stages===true
      peer.room=r
      return register(peer,m,r)
    }
    if(!r)return problem(peer,'Create or join a room first.')
    if(r.persistent){
      if(m.type==='leave'){
        release(peer)
        changed(r)
        return peer.ws.close(1000,'Left room')
      }
      if(m.type==='setup')return setup(peer,m,r)
      if(m.type==='end'){
        if(peer!==r.host)return problem(peer,'Only the host can end the race.')
        if(r.race)resetLobby(r)
        return
      }
      if(m.type==='return'){
        if(r.race){peer.waiting=true;changed(r)}
        return
      }
    }
    if(m.type==='stageTire'&&!r.chariot){
      // Late selections cannot change a running car or a different venue.
      if(r.race||r.options.track!==m.track)return
      if(!Meeting.isStage(m.track)||!Strategy.available({kind:r.options.series},m.compound))
        return problem(peer,'Unknown stage tire.')
      r.options.compounds[peer.slot]=m.compound
      return lobby(r)
    }
    if(m.type==='pod'&&r.options.pods){
      if(r.race)return
      if(!validPod(m.pod))return problem(peer,'Unknown pod model.')
      r.options.pods[peer.slot]=m.pod
      return lobby(r)
    }
    if(m.type==='tuner'&&r.options.tuners){
      if(r.race)return
      if(!validTuner(m.tuner))return problem(peer,'Unknown tuner model.')
      r.options.tuners[peer.slot]=m.tuner
      return lobby(r)
    }
    if(m.type==='legend'&&r.options.legends){
      if(r.race)return
      if(!validLegend(m.legend))return problem(peer,'Unknown stock livery.')
      r.options.legends[peer.slot]=m.legend
      return lobby(r)
    }
    if(m.type==='ride'&&!r.chariot&&r.options.series==='chaos'){
      // A simultaneous start wins over a late selection. Never rewrite a
      // running race, or trust a slot supplied by the selecting player.
      if(r.race)return
      if(!Roster.valid(m.driver,r.options.track,'chaos'))return problem(peer,'Unknown Total Chaos ride.')
      const car=seatCar('chaos',m.driver),tire=startingTire(car,m.compound)
      if(!Strategy.available(car,tire))return problem(peer,'Unknown tire compound.')
      r.options.compounds[peer.slot]=tire
      r.options.drivers[peer.slot]=m.driver
      return lobby(r)
    }
    if(m.type==='start'){
      const host=r.persistent?peer===r.host:peer.slot===0
      const connected=r.peers.filter(online).length
      if(host&&!r.race&&connected<2&&(r.persistent||r.chariot||r.maxPlayers===MAX_PLAYERS))
        return send(peer,{type:'error',retry:true,message:'Wait for at least one more driver.'})
      if(!host||connected<2||r.race)return problem(peer,'The host can start with at least two drivers.')
      // Account for every simulated car, including 33-car stock grids.
      let seats=r.options.noAI?connected:r.options.gridSize
      for(const other of rooms.values())if(other.race)seats+=other.options.gridSize
      if(seats>88)return send(peer,{type:'error',retry:true,message:'The race server is busy. Please try again shortly.'})
      try{
        if(r.persistent){
          if(connected<r.peers.length){
            for(const p of r.peers)if(!online(p))release(p)
            changed(r)
          }
          r.round++
        }
        if(r.calendar&&r.stage===r.calendar.length){
          r.stage=0
          for(const p of r.peers)p.points=0
        }
        if(r.maxPlayers===MAX_PLAYERS)r.options.players=r.peers.length
        r.race=r.chariot?Chariot.race(r.options):factory(r.options)
        r.started=r.last=now()
        // Ten mountain laps cover over 600 km. Allow even a harness team
        // to finish, while keeping the normal two-hour limit for short races.
        const pace=['chariot','chaos','atv'].includes(r.options.series)?12:28
        const metres=(LENGTHS[r.options.track]||0)*r.options.laps
        r.timeLimit=Math.max(7200000,Math.ceil(metres*1000/pace))
        for(const p of r.peers)p.lastInput=r.started
        r.carry=0
        broadcast(r)
      }catch(e){abort(r,e)}
    }else if(m.type==='input'){
      if(!r.race||peer.waiting)return
      if(r.chariot)return Chariot.input(peer,m,ms,problem)
      // Tire eligibility follows the current vehicle, including a stolen one.
      const car=r.previous?.cars?.at(-1-peer.slot)??seatCar(r.options.series,r.options.drivers[peer.slot])
      const input=control(m,r,car)
      if(!input)return problem(peer,'Invalid driver input.')
      if(m.seq!==undefined&&m.seq<=peer.seq)return
      // Keep each driver's chosen mode for the heat, including brief
      // input drops, menu pauses and reconnects. Reset it in the lobby.
      if(peer.input.transmission)input.transmission=peer.input.transmission
      if(input.service){
        // A late confirmation must not become a request for another
        // stop. Only allow it after this seat has reached its own box.
        const pit=r.previous?.cars?.at(-1-peer.slot)?.pit
        if(!pit||pit.confirmed||pit.served||!['parked','service'].includes(pit.phase)){
          input.box=null;input.repair=false;delete input.service
        }
      }
      peer.input=input
      peer.seq=m.seq??peer.seq+1
      peer.lastInput=ms
    }else problem(peer,'Unsupported command.')
  }
  function connect(ws,chariot){
    const peer={ws,chariot,created:now(),seq:-1,input:neutral(),lastInput:0,alive:true,strikes:0,
      budget:100,updated:now()}
    clients.add(peer)
    ws.on('pong',()=>{peer.alive=true;peer.missed=0})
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
    if(!r.persistent)return finish(r,'The race could not continue. Create a new room.')
    resetLobby(r)
    for(const p of r.peers)if(online(p))
      send(p,{type:'error',retry:true,message:'This race stopped unexpectedly. Your room is still open.'})
  }
  function tick(){
    const ms=now()
    for(const r of rooms.values()){
      expire(r,ms)
      if(!r.race||r.persistent&&!r.peers.some(active))continue
      if(ms-r.started>r.timeLimit){r.persistent?resetLobby(r):finish(r,'Race timed out.');continue}
      // 90 Hz physics, 22.5 Hz snapshots. Bound catch-up on server stalls.
      r.carry+=Math.max(0,Math.min(.25,(ms-r.last)*.001))
      r.last=ms
      if(r.carry<DT)continue
      const inputs=r.chariot?r.peers:r.peers.map(p=>{
        if(!p||p.waiting)return neutral(true)
        if(ms-p.lastInput>450)return {...p.input,turn:0,throttle:0,walkX:0,walkY:0,shift:0,clutch:false,shiftClutch:false,handbrake:false,boost:false,jet:false,pitchAxis:0,jamHold:false,steal:false,fire:false,police:false,action:null,actionSeq:0}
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
    for(const r of rooms.values()){
      if(r.persistent)expire(r,ms)
      else if(!r.race&&ms-r.created>600000)finish(r,'Lobby expired.')
    }
    for(const peer of clients){
      if(peer.ws.readyState!==WebSocket.OPEN)continue
      // A suspended tab may still answer ping frames while the game is frozen.
      const unresponsive=!peer.alive&&(!peer.room?.persistent||peer.missed)
      if(unresponsive||(!peer.room&&!peer.pendingRoom&&ms-peer.created>20000)||
          (peer.room?.race&&!peer.waiting&&ms-peer.lastInput>60000)){peer.ws.terminate();continue}
      peer.missed=!peer.alive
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
    sessions.clear()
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
