'use strict'
// Only steering, pedals, ignition and pit orders are client controlled.
// Authoritative race snapshots supply damage, timing, scoring and contact.
const Online=(()=>{
  const endpoint='wss://dfe-pocket-formula-race.onrender.com/'
  let socket,room,sequence=0,sendLoop,retryTimer,requestEpoch=0,started=false,order=null
  let latest,previous,arrived,notice='',final=false,latency=0,localInput=null
  const sent=new Map()
  const status=msg=>textAt('roomMessage',msg)
  function stop(){
    requestEpoch++
    clearTimeout(retryTimer);clearInterval(sendLoop)
    const ws=socket
    socket=room=latest=previous=order=localInput=null
    sequence=latency=0;sent.clear()
    started=final=false;notice=''
    if(ws)ws.close()
  }
  function leave(){
    stop();Garage.modal();RaceAudio.silence()
    if(location.hash.startsWith('#room='))history.replaceState(null,'',location.pathname+location.search)
  }
  function description(o){
    return Garage.label(o.track)+' · '+o.laps+(o.laps===1?' lap':' laps')+' · '+o.level+' damage'+
      '\n2 drivers + '+(Roster.size(o.gridSize)-2)+' AI'
  }
  function lobby(msg=''){
    stop()
    Garage.modal('lobby')
    $('connect').hidden=false;$('waiting').hidden=true
    $('roomSettings').textContent=description(Garage.options())+' · Host sets the race.'
    $('leaveRoom').textContent='Back'
    status(msg||'Pick your driver and tires in Race setup. Race time keeps running if you pause online.')
  }
  function waiting(packet){
    room=packet
    const host=!room.slot,grid=Roster.grid(room.drivers,room.gridSize)
    const seat=slot=>{
      const car=grid[grid.length-1-slot]
      return '#'+car.number+'  '+car.name+'  ·  '+room.compounds[slot]
    }
    $('connect').hidden=true;$('waiting').hidden=false
    textAt('roomSettings',description(room))
    textAt('invite',room.code)
    textAt('seats','Host    '+seat(0)+'\nGuest  '+(room.players===2?seat(1):'Open seat'))
    textAt('copy','Copy link')
    textAt('leaveRoom','Leave room')
    $('launch').hidden=!host||room.players!==2
    $('launch').disabled=false
    status(host?room.players===2?'Both drivers ready.':'Give your friend the code or the invite link.':'Waiting for the host to start.')
  }
  function join(joining){
    const code=$('code').value.trim().toUpperCase()
    if(joining&&!/^[A-Z0-9]{6}$/.test(code))return status('Enter a six-character room code.')
    if(sfx)RaceAudio.unlock()
    const opts=Garage.options()
    const packet={type:joining?'join':'create',wire:2,compact:true,indy:true,code,laps:opts.laps,level:opts.level,track:opts.track,
      gridSize:Roster.size(opts.gridSize),driver:opts.drivers[0],compound:opts.compounds[0]}
    const id=++requestEpoch,deadline=performance.now()+85000
    $('connect').hidden=true
    status('Connecting to race server… The first room can take a minute to wake up.')
    function connect(){
      if(requestEpoch!==id)return
      const ws=socket=new WebSocket(endpoint)
      const timeout=setTimeout(()=>{if(socket===ws&&!room)ws.close()},17500)
      ws.onopen=()=>{if(ws===socket)ws.send(JSON.stringify(packet))}
      ws.onmessage=e=>{
        if(ws!==socket)return
        const msg=JSON.parse(e.data)
        if(msg.type==='room'){
          clearTimeout(timeout)
          if(!msg.gridSize)return lobby('The race server is updating. Try again in a minute.')
          waiting(msg)
        }
        else if(msg.type==='state')receive(msg)
        else if(msg.type==='left')notice='Other driver left'
        else if(msg.type==='error'){
          if(started){if(!me.d.out)lobbyError(msg.message)}
          else if(room&&msg.retry){$('launch').disabled=false;status(msg.message)}
          else lobby(msg.message)
        }
      }
      ws.onclose=()=>{
        clearTimeout(timeout)
        if(ws!==socket||final)return
        if(!room&&performance.now()<deadline){
          retryTimer=setTimeout(connect,1400)
          return
        }
        if(started&&me.d.out){notice='Disconnected';final=true;clearInterval(sendLoop);return}
        lobbyError('Lost the race connection. Create or join another room.')
      }
    }
    connect()
  }
  function lobbyError(msg){
    stop();showMenu('grid');lobby(msg)
  }
  function send(){
    if(!started||!socket||socket.readyState!==1||socket.bufferedAmount>8192)return
    const command=state==='run'&&!Garage.sheet&&!me.d.out?controls():{turn:0,throttle:0}
    localInput=command
    sent.set(++sequence,performance.now());sent.delete(sequence-64)
    socket.send(JSON.stringify({type:'input',...command,engineOff:!!me.engineOff,seq:sequence,box:order?.box||null,repair:!!order?.repair}))
  }
  // Each compact row corresponds to the same grid slot as its last full
  // snapshot. Keep both frames immutable for the render loop's interpolation.
  function unpack(update,base){
    if(update.cars)return update
    const cars=update.rows.map(([s,t,v,u,yaw,steer,pedal,impact,place,changes],i)=>({
      ...base.cars[i],...changes,s,t,v,u,yaw,steer,pedal,impact,place
    }))
    return {clock:update.clock,count:update.count,startDuration:base.startDuration,cars}
  }
  function receive(packet){
    if(!room)return
    if(!started){
      reset(room.level,Math.random,{...room,online:true})
      me=cars[cars.length-1-room.slot];started=true;Garage.modal()
      beginRace()
      sendLoop=setInterval(send,35);send()
    }
    const now=performance.now()
    const stamp=sent.get(packet.ack[room.slot])
    if(stamp!=null)latency+=(now-stamp-latency)*.15
    previous=latest;latest=unpack(packet.state,previous);arrived=now
    const self=latest.cars[me.id]
    if(self.pit||self.d.out||self.finished)order=null
    if(packet.ended){final=true;clearInterval(sendLoop)}
    if(state!=='run'||self.finished||packet.ended)advance(now)
    if(self.finished&&!self.d.out)showMenu('done')
    else if(self.d.out&&state==='paused')beginRace()
  }
  // Smooth positions between server frames. Use short bounded dead reckoning
  // for our own car, and never predict a pit, impact, finish or retirement.
  function advance(now){
    if(!latest)return
    const dt=max(0,min(.12,(now-arrived)/1000))
    const before=clock
    clock=latest.clock;count=latest.count;startDuration=latest.startDuration
    const elapsed=max(0,clock-before)
    // A distant pit stop or impact must not freeze prediction for everyone.
    const own=latest.cars[me.id]
    const contact=latest.cars.some(c=>(c.impact>.04||c.d.out&&c.v>0)&&abs(roadGap(own,c))<16)
    for(const next of latest.cars){
      const c=cars[next.id],old=previous?.cars[next.id]
      if(elapsed>0){
        for(let i=0;i<4;i++)if(c.d.tires[i]<1&&next.d.tires[i]===1)scatter(c,'wheel',i%2?1:-1,i)
        for(const zone of ['front','rear'])if(c.d[zone]<1&&next.d[zone]===1)scatter(c,'wing',1,0,zone)
        for(let i=0;i<6;i++)if(c.d.crush[i]<.42&&next.d.crush[i]>=.42){
          scatter(c,'panel',i%2?1:-1,i<2?0:2,i<2?'front':i<4?'side':'rear')
        }
        if(next.impact>.12&&next.impact>c.impact+.05)scatter(c,'spark',1)
      }
      // Keep our switch responsive while older snapshots are in flight.
      // The server owns pit handoff and all other drivers' ignitions.
      const d=c.d,engineOff=c.engineOff
      Object.assign(c,next)
      if(c===me&&!next.pit)c.engineOff=engineOff
      c.d=Object.assign(d,next.d)
      if(!contact&&!c.finished&&!c.d.out&&old&&count<=0&&c.impact<.04&&old.impact<.04){
        const span=max(.001,latest.clock-previous.clock)
        // Use one time for the whole field so that overtakes cannot show
        // cars a car-length apart from their real contact point.
        const progress=min(.07,dt+latency*.0002)
        const a=clamp(progress/span,-1,1.6)
        if(abs(next.s-old.s)<16&&span>.01&&!next.pit&&!old.pit){
          c.s+=a*(next.s-old.s);c.t+=a*(next.t-old.t)
          c.yaw+=a*angle(next.yaw-old.yaw)
          if(c===me&&localInput)c.steer+=.45*(localInput.turn-c.steer)
        }
      }
      if(elapsed>0)Skid.step(c,elapsed,c.pedal,clock)
    }
    if(elapsed>0){
      particlesStep(min(.1,elapsed))
      impactPulse=me.impact>0&&me.impact>(previous?.cars[me.id]?.impact||0)?me.impact:0
    }
  }
  function hud(){
    $('netInfo').hidden=false
    const other=cars[cars.length-2+room.slot]
    const detail=other.d.out?'retired':other.finished?'finished':other.pit?'in pits':'P'+other.place
    textAt('netInfo',notice||('You #'+me.number+'  ·  #'+other.number+' '+detail))
  }
  function init(){
    $('onlineBtn').onclick=()=>lobby()
    $('createRoom').onclick=()=>join(false)
    $('joinRoom').onclick=()=>join(true)
    $('code').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();join(true)}}
    $('leaveRoom').onclick=leave
    $('launch').onclick=()=>{
      if(room?.players!==2||room.slot!==0||socket?.readyState!==1)return
      $('launch').disabled=true
      socket.send(JSON.stringify({type:'start'}))
    }
    $('copy').onclick=async()=>{
      if(!room)return
      const link=location.origin+location.pathname+'#room='+room.code
      try{await navigator.clipboard.writeText(link);textAt('copy','Copied')}
      catch{status('Share room code '+room.code+' or this link: '+link)}
    }
    const invite=location.hash.match(/^#room=([A-Z0-9]{6})$/i)
    if(invite){$('code').value=invite[1];lobby('Your room code is filled in. Tap Join to take the second seat.')}
  }
  return {init,leave,stop,hud,advance,get active(){return started},get ended(){return final},get order(){return order},set order(v){order=v}}
})()
