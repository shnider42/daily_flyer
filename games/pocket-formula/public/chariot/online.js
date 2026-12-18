'use strict'

// A room can run many authoritative races. Only held controls and numbered button
// presses go upstream. The camera, sound and HUD share one stable view.
globalThis.CircusOnline=(()=>{
  const endpoint='wss://dfe-pocket-formula-race.onrender.com/chariot'
  const {abs,min,max,sin,cos,atan2}=Math
  const neutral={steer:0,push:0,brake:0,walkX:0,walkY:0}
  const axis=(v,lo=0)=>Number.isFinite(v)?max(lo,min(1,v)):0
  const angle=(a,b,t)=>a+atan2(sin(b-a),cos(b-a))*t
  const validId=n=>Number.isInteger(n)&&n>=0&&n<CircusRace.teams.length
  function validRoom(m){
    return m.wire===1&&Array.isArray(m.teams)&&m.teams.length===m.players&&
      m.teams.every(validId)&&new Set(m.teams).size===m.players&&validId(m.teams[m.slot])&&
      Array.isArray(m.fields)&&['s','x','walk'].every(name=>m.fields.includes(name))
  }
  function decode(room,data){
    const {fields}=room
    if(!data||!Array.isArray(data.rows)||data.rows.length!==CircusRace.teams.length)return
    const racers=[]
    for(const row of data.rows){
      if(!Array.isArray(row)||row.length!==fields.length)return
      const racer={}
      for(let i=0;i<row.length;i++)racer[fields[i]]=row[i]
      racers.push(racer)
    }
    return racers
  }

  // Render between confirmed poses, never ahead of a collision or the
  // finish line. A runner and a parked cart have independent coordinates.
  function interpolate(view,old,current,t){
    for(let i=0;i<view.length;i++){
      const r=view[i],a=old[i],b=current[i]
      if(a.out!==b.out||a.broken!==b.broken||a.finished!==b.finished||
        !!a.walk!==!!b.walk||b.finished||b.out)continue
      if(abs(a.s-b.s)<6&&abs(a.x-b.x)<3){
        r.s=a.s+(b.s-a.s)*t
        r.x=a.x+(b.x-a.x)*t
      }
      const f=a.walk,w=b.walk
      if(!w||abs(f.s-w.s)>2||abs(f.x-w.x)>2||w.stun>f.stun)continue
      r.walk.s=f.s+(w.s-f.s)*t
      r.walk.x=f.x+(w.x-f.x)*t
      r.walk.yaw=angle(f.yaw,w.yaw,t)
      r.walk.stride=angle(f.stride,w.stride,t)
    }
  }

  return class CircusOnline{
    constructor(callbacks={},url=endpoint){
      this.callbacks=callbacks
      this.url=url
      this.stop()
    }
    close(){
      clearTimeout(this.retry)
      clearTimeout(this.timeout)
      const ws=this.socket
      this.socket=null
      if(ws)ws.close()
    }
    stop(){
      this.close()
      this.room=null
      this.resetRace()
    }
    resetRace(){
      clearInterval(this.timer)
      this.state=this.latest=this.previous=null
      this.syncing=false
      this.count=this.seq=this.actionSeq=this.latency=0
      this.lastSample=this.lastSend=-Infinity
      this.launching=false
      this.held=neutral
      this.pending=[]
      this.sent=new Map()
      this.ended=false
    }
    get saved(){return globalThis.RoomLink?.saved(this.url)||''}
    get host(){return this.room?.slot===(this.room?.host??0)}
    get players(){
      const r=this.room
      return r.teams.filter((_,i)=>!r.away?.includes(i)&&!r.gone?.includes(i)).length
    }
    get connected(){return !!this.room&&this.socket?.readyState===1}
    get active(){return !!this.state&&!this.ended}

    fail(message){
      this.stop()
      this.callbacks.error?.(message,false)
    }
    connect(opts,code='',resume=false){
      this.stop()
      const {team,laps,difficulty}=opts
      const request=code?{type:'join',wire:1,team,code:code.trim().toUpperCase()}:
        {type:'create',wire:1,team,laps,difficulty,footStart:!!opts.footStart}
      if(globalThis.RoomLink){
        const link=this.socket=new RoomLink(this.url,{
          status:message=>this.callbacks.status?.(message),
          error:message=>this.fail(message),
          message:m=>this.message(m),
          lost:()=>{
            // Discard taps and axes from the old connection. Resume with a
            // neutral sample only after receiving the authoritative snapshot.
            this.syncing=true
            this.launching=false
            this.held=neutral
            this.pending.length=0
            this.sent.clear()
            this.callbacks.lost?.()
          }
        })
        link.connect(resume?{type:'resume',code}:request)
        return
      }
      const deadline=performance.now()+85000
      const connect=()=>{
        let ws
        try{ws=this.socket=new WebSocket(this.url)}
        catch{return this.fail('Cannot open a connection to the race server.')}
        const lost=()=>{
          // A cancelled attempt must not reopen a socket over a newer one.
          if(ws!==this.socket)return
          if(this.room)return this.fail('Race connection lost. Create or join another room.')
          this.close()
          if(deadline-performance.now()<1500)return this.fail('The race server did not respond. Try again shortly.')
          this.retry=setTimeout(connect,1400)
        }
        this.timeout=setTimeout(lost,min(17500,max(1,deadline-performance.now())))
        ws.onclose=lost
        ws.onopen=()=>{if(ws===this.socket)ws.send(JSON.stringify(request))}
        ws.onmessage=e=>{
          if(ws!==this.socket)return
          let m
          try{m=JSON.parse(e.data)}catch{return this.fail('Invalid race data. Reload the game.')}
          this.message(m)
        }
      }
      this.callbacks.status?.('Connecting… The server may take a minute to wake up.')
      connect()
    }
    message(m){
      if(m?.type==='room'){
        clearTimeout(this.timeout)
        if(!validRoom(m)||this.active&&!m.persistent)
          return this.fail('Race server version changed. Reload the game.')
        const racing=m.phase==='race'
        if(!racing||m.round!==this.room?.round||this.ended)this.resetRace()
        this.syncing=racing
        this.room=m
        this.callbacks.room?.(m)
      }else if(m?.type==='state')this.receive(m)
      else if(m?.type==='presence'&&this.room){
        const {host,away,gone,waiting}=m
        Object.assign(this.room,{host,away,gone,waiting})
        this.callbacks.presence?.(this.room)
      }else if(m?.type==='left')this.callbacks.left?.(m.slot)
      else if(m?.type==='error'){
        if(m.retry&&this.room){
          this.launching=false
          this.callbacks.error?.(m.message,true)
        }else this.fail(m.message)
      }
    }
    command(type,options={}){
      if(!this.connected||this.syncing)return false
      return this.socket.send(JSON.stringify({type,...options}))!==false
    }
    start(){
      if(this.launching||!this.host||this.active||this.room.phase==='waiting'||this.players<2)return false
      this.launching=this.command('start')
      return this.launching
    }
    receive(m){
      if(this.ended||this.room?.phase==='waiting'||!this.syncing&&this.latest&&m.frame<=this.latest.frame)return
      const racers=this.room&&decode(this.room,m.state)
      if(!racers||!Number.isFinite(m.count)||!Number.isFinite(m.state.time))
        return this.fail('Race data changed. Reload the game.')
      const now=performance.now(),{slot,teams}=this.room
      const first=!this.state,resync=this.syncing
      if(first||resync){
        this.seq=max(0,m.ack?.[slot]??0)
        this.actionSeq=max(0,m.actions?.[slot]??0)
        this.latest=null
        this.syncing=this.launching=false
        if(this.room.persistent&&this.room.phase!=='race'){
          this.room.phase='race'
          this.room.round=m.round??this.room.round+1
        }
      }
      if(first){
        const field=CircusRace.teams.map((team,id)=>({...team,id}))
        this.state={racers:field,player:field[teams[slot]],events:[]}
      }
      const stamp=this.sent.get(m.ack?.[slot])
      if(stamp!=null){
        this.latency+=(now-stamp-this.latency)*(this.latency ? .2 : 1)
        this.sent.delete(m.ack[slot])
      }
      if(this.pending[0]?.id<=m.actions?.[slot])this.pending.shift()

      const {rows,events,...stats}=m.state
      const view=this.state
      if(resync)view.events.length=0
      if(stats.laurels)stats.laurels=CircusRace.unpackLaurels(stats.laurels)
      Object.assign(view,stats)
      // Bound the backlog when a browser throttles rendering in a hidden tab.
      if(events?.length){
        view.events.push(...events)
        if(view.events.length>128)view.events.splice(0,view.events.length-128)
      }
      for(let i=0;i<racers.length;i++){
        const r=racers[i]
        Object.assign(view.racers[i],r)
        if(r.walk)view.racers[i].walk={...r.walk}
      }
      this.previous=this.latest
      this.latest={racers,time:view.time,count:m.count,frame:m.frame,arrived:now}
      // Late packets must not rewind the countdown and sound a horn twice.
      this.count=first?m.count:min(this.count,m.count)
      if(m.ended){
        view.done=this.ended=true
        clearInterval(this.timer)
        if(!this.room.persistent)this.close()
      }else if(first){
        this.timer=setInterval(()=>{
          const now=performance.now()
          if(!globalThis.RoomLink&&now-this.latest.arrived>12000)this.fail('Race connection timed out. Please rejoin from a new room.')
          else if(now-this.lastSend>=32)this.send(now)
        },35)
      }
      if((first||resync)&&!m.ended)this.send(now)
      if(first)this.callbacks.start?.(view,this.count)
      else if(resync)this.callbacks.resumed?.()
    }
    send(now){
      if(!this.active||this.syncing||!this.connected||this.socket.bufferedAmount>8192)return
      // A sleeping or occluded tab may still run its networking timer.
      // Never let it keep a horse surging or an unattended runner moving.
      if(now-this.lastSample>350){this.held=neutral;this.pending.length=0}
      const seq=++this.seq,pulse=this.pending[0]
      this.socket.send(JSON.stringify({
        type:'input',seq,...this.held,
        action:pulse?.action??null,bash:pulse?.bash??0,actionSeq:pulse?.id??0
      }))
      this.sent.set(seq,now)
      this.sent.delete(seq-96)
      this.lastSend=now
    }
    advance(input,now=performance.now()){
      if(!this.active||this.syncing||!this.connected)return this.count
      const a=this.previous,b=this.latest
      const elapsed=max(0,(now-b.arrived)/1000)
      this.count=b.count>0?min(this.count,max(.001,b.count-min(.06,elapsed))):0
      if(a&&b.time>a.time&&b.time-a.time<.15){
        interpolate(this.state.racers,a.racers,b.racers,min(1,elapsed/(b.time-a.time)))
      }
      const v=input?{
        steer:axis(input.steer,-1),brake:axis(input.brake),push:axis(input.push),
        walkX:axis(input.walkX,-1),walkY:axis(input.walkY,-1)
      }:neutral
      const changed=Object.keys(v).some(k=>abs(v[k]-this.held[k])>.04)
      this.held=v
      this.lastSample=now
      // Repeat each press until the simulation consumes that exact sequence
      // number. A later sample with neutral steering must not erase a tap.
      if(!input)this.pending.length=0
      else if(!this.count&&(input.bash||input.action)&&this.pending.length<4){
        this.pending.push({id:++this.actionSeq,bash:input.action?0:input.bash,action:input.action||null})
      }
      // Bound even analog input and local spam below the server's 80 Hz limit.
      if(now-this.lastSend>=18&&(changed||this.pending.length||now-this.lastSend>=35))this.send(now)
      return this.count
    }
  }
})()
