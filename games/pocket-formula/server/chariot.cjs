'use strict'

// Chariot rooms share admission limits and the fixed-step clock with the car
// races. Each seat owns a single team. Only the server can move a driver,
// award a spare team, damage a chariot or classify a finish.
const Race=require('../public/chariot/race.js')

const N=Race.teams.length
const FIELDS=['s','x','vx','speed','stamina','hp','push','winded','bash','cooldown','stun',
  'place','out','finished','kills','finishTime','bestLap','lastLap','lapStart','wreckTime',
  'human','broken','stopping','spares','retired','startRun','walk','laurels','horses','wheels','runaway']
const ACTIONS=['toggle','roll','recall','retire','use']
const signed=v=>Number.isFinite(v)&&Math.abs(v)<=1
const positive=v=>signed(v)&&v>=0
const integer=v=>Number.isSafeInteger(v)&&v>=0
const round=v=>Math.round(v*1000)/1000
const short=v=>typeof v==='number'?round(v):v

function validSettings({laps,difficulty,footStart=false}){
  return typeof footStart==='boolean'&&[1,3,7].includes(laps)&&['easy','normal','hard'].includes(difficulty)
}

function open(peer,m,ms,rooms,inviteCode,problem) {
  if(m.wire!==1)return problem(peer,'Reload Pocket Chariots to join this race.')
  if(!integer(m.team)||m.team>=N)return problem(peer,'Choose a driver.')
  let r
  if(m.type==='create'){
    if(rooms.size>=16)return problem(peer,'All rooms are busy. Please try again soon.')
    const {laps,difficulty,footStart=false}=m
    if(!validSettings(m))
      return problem(peer,'Invalid chariot race settings.')
    r={chariot:true,code:inviteCode(rooms),peers:[],created:ms,frame:0,
      options:{laps,difficulty,footStart,teams:[],gridSize:N}}
    rooms.set(r.code,r)
  }else{
    const code=typeof m.code==='string'?m.code.trim().toUpperCase():''
    r=rooms.get(code)
    if(!r?.chariot||r.race||r.peers.length>=N)
      return problem(peer,'Room not found, full, or already racing.')
  }
  // A second player can request the same driver. Walk forward through the
  // roster until we find a vacant team. The lobby shows the assigned names.
  let team=m.team
  while(r.options.teams.includes(team))team=(team+1)%N
  peer.room=r
  peer.slot=r.peers.length
  peer.pulses=[]
  peer.actionAck=0
  peer.queued=0
  r.options.teams.push(team)
  r.peers.push(peer)
  return r
}

function lobby(r,send){
  const {teams,laps,difficulty,footStart}=r.options
  for(const peer of r.peers)if(peer)send(peer,{
    type:'room',wire:1,code:r.code,slot:peer.slot,players:teams.length,
    teams,laps,difficulty,footStart,fields:FIELDS
  })
}

function detach(r,slot,rooms,send,finish){
  if(!r.peers.some(Boolean)){rooms.delete(r.code);return}
  if(r.race){
    // Never renumber an active seat. The next tick retires the missing
    // driver even if the host disconnected and everyone else races on.
    for(const p of r.peers)if(p)send(p,{type:'left',slot})
  }else if(!slot)finish(r,'The host left the room.')
  else{
    r.peers.splice(slot,1)
    r.options.teams.splice(slot,1)
    r.peers.forEach((p,i)=>{p.slot=i})
    lobby(r,send)
  }
}

function input(peer,m,ms,problem){
  const {seq,steer,push,brake,walkX=0,walkY=0,action=null,bash=0,actionSeq=0}=m
  const pulse=action!==null||bash!==0
  if(!integer(seq)||!signed(steer)||!positive(push)||!positive(brake)||
      !signed(walkX)||!signed(walkY)||![-1,0,1].includes(bash)||
      (action!==null&&!ACTIONS.includes(action))||!integer(actionSeq)||
      pulse!==(actionSeq>0)||(action!==null&&bash!==0))
    return problem(peer,'Invalid chariot input.')
  if(seq<=peer.seq)return
  // A tap and release can both arrive before the next physics tick. Keep
  // pulses separate from held axes, deduplicate retransmissions and bound
  // the pending queue independently of the socket's message rate limit.
  if(actionSeq>peer.queued){
    if(peer.pulses.length>=4)return problem(peer,'Too many pending actions.')
    peer.queued=actionSeq
    peer.pulses.push({action,bash,actionSeq,ms})
  }
  peer.seq=seq
  peer.lastInput=ms
  peer.input={steer,push,brake,walkX,walkY}
}

function controls(peer,ms){
  if(!peer||peer.waiting)return {disconnected:true}
  const axes=ms-peer.lastInput>450||peer.seq<0?{}:peer.input
  const pulse=peer.pulses.shift()
  if(!pulse)return axes
  peer.actionAck=pulse.actionSeq
  if(ms-pulse.ms>450)return axes
  return {...axes,bash:pulse.bash,action:pulse.action}
}

function row(r){
  // The lobby supplies the column order once. Walk stays a named object
  // so that small changes to gait and roll animation are easy to share.
  return FIELDS.map(k=>{
    if(k==='walk'&&r.walk){
      const w={}
      for(const key in r.walk)w[key]=short(r.walk[key])
      return w
    }
    return short(r[k])
  })
}

// A complete inventory fits in one integer plus the few loose wreaths.
// Sending it every time keeps a throttled spectator in sync after a drop.
function inventory(state){
  let mask=0
  const drops=[]
  for(const l of state.laurels){
    if(l.dropped)drops.push([l.index,round(l.s),round(l.x)])
    else mask|=1<<l.index
  }
  return {mask,drops}
}

function race({teams,laps,difficulty,footStart}){
  const state=Race.create({foot:true,humans:teams,team:teams[0],laps,difficulty,footStart})
  const inputs=Array(N)
  let countdown=270,deadline=120+80*laps,expired=false
  return {
    step(dt,peers,ms){
      for(let i=0;i<teams.length;i++)inputs[teams[i]]=controls(peers[i],ms)
      if(countdown>0){countdown--;return}
      // A driver can explore the arena on foot, but cannot hold a shared
      // race open forever. Preserve legitimate finishes at the time limit.
      if(state.time>=deadline){
        expired=true
        for(const id of teams)inputs[id]={disconnected:true}
      }
      Race.step(state,inputs,dt)
      for(const id of teams){
        const r=state.racers[id]
        if(r.finished)deadline=Math.min(deadline,r.finishTime+60)
      }
    },
    ended:()=>state.done,
    packet(drainEvents=true){
      return {count:countdown/90,state:{
        time:state.time,laps,difficulty,foot:true,footStart,done:state.done,remaining:Math.max(0,round(deadline-state.time)),expired,
        rows:state.racers.map(row),wrecks:state.wrecks,
        loose:state.loose.map(f=>({id:f.id,horse:f.horse,side:f.side,age:round(f.age),s:round(f.s),
          x:round(f.x),speed:round(f.speed),vx:round(f.vx),z:short(f.z)})),
        events:drainEvents?state.events.splice(0):[],laurels:inventory(state)
      }}
    }
  }
}
module.exports={validSettings,open,lobby,detach,input,race}
