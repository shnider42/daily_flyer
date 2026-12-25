'use strict'
// Only input is client controlled. The server owns both car and foot
// positions, transitions at the barrier, damage, timing and scoring.
const Online=(()=>{
  const endpoint='wss://dfe-pocket-formula-race.onrender.com/'
  const {maxPlayers}=Roster
  let socket,room,sequence=0,sendLoop,started=false,order=null
  let latest,previous,arrived,final=false,latency=0,localInput=null
  let actionSeq=0,pending=null,queuedAction=null,pendingRide=null,pendingPod=null,pendingTuner=null,noticeTimer,returning=false,starting=false
  const sent=new Map(),slideFrames=new Map(),departed=new Set()
  const stageChoices=[]
  let pendingTire=null,pendingLegend=null
  const status=msg=>textAt('roomMessage',msg)
  const host=()=>room?.slot===(room?.host??0)
  const present=()=>room.players-(room.away?.length||0)-(room.gone?.length||0)
  const results=()=>state==='done'||state==='retired'
  function notice(msg,brief=false){
    clearTimeout(noticeTimer)
    $('roomNotice').hidden=!msg
    textAt('roomNotice',msg)
    if(brief)noticeTimer=setTimeout(()=>notice(''),2000)
  }
  function clearFrames(){
    clearInterval(sendLoop)
    latest=previous=order=localInput=null
    sequence=latency=actionSeq=0;pending=queuedAction=null;sent.clear();slideFrames.clear()
  }
  function stop(){
    const ws=socket
    socket=room=null
    clearFrames()
    started=final=returning=starting=false;pendingRide=pendingPod=pendingTuner=pendingLegend=pendingTire=null;departed.clear()
    $('raceCode').hidden=$('roomBar').hidden=true
    notice('')
    if(ws)ws.close()
  }
  function leave(){
    stop()
    // A confirmed lobby switch may have changed our saved grid preview.
    if(state!=='grid'||['chaos','pod','tuner','stock'].includes(Garage.options().series))showMenu('grid')
    else{Garage.modal();RaceAudio.silence()}
    if(location.hash.startsWith('#room='))history.replaceState(null,'',location.pathname+location.search)
  }
  function description(o){
    if(isStage(o.track))return Garage.label(o.track)+' · Timed rally stage\n'+
      (o.players>=2?o.players:'2–4')+' drivers · Shared start · No contact'
    const size=Roster.size(o.gridSize)
    const field=o.noAI?(o.players>=2?o.players+' drivers':'Players only')+' · No AI':
      o.players>=2?o.players+' drivers + '+(size-o.players)+' AI':size+' starters · AI fills the grid'
    const label=Roster.labels[Roster.series(o.track,o.series)]
    const event=o.event&&typeof Meeting!=='undefined'?
      (o.rules==='chaos'?'Chaos':o.rules==='competitive'?'Competitive':'Casual')+' · '+Meeting.labels[o.event]+
      (o.cup?(o.cup.stage===3?' · Final standings':' · Round '+(o.cup.stage+1)+'/3'):'')+'\n':''
    return event+(o.footStart?'On foot · ':'')+Garage.label(o.track)+' · '+label+
      ' · '+o.laps+(o.laps===1?' lap':' laps')+' · '+o.level+' damage\n'+field
  }
  function lobby(msg=''){
    stop()
    if(globalThis.RoomLink)cancelEdit()
    Garage.modal('lobby')
    $('connect').hidden=false;$('waiting').hidden=true
    $('launch').disabled=false
    const aiLabel=$('noAI').parentElement
    if(aiLabel)aiLabel.hidden=isStage(Garage.options().track)
    const preview=()=>textAt('roomSettings',description({...Garage.options(),...(typeof RaceDesk!=='undefined'?RaceDesk.options():{}),noAI:$('noAI').checked,
      footStart:typeof Timing!=='undefined'&&Timing.footStart})+' · Host sets the race.')
    $('noAI').onchange=preview
    preview()
    $('leaveRoom').textContent='Back'
    status(msg||'The race continues while paused. If you disconnect, return to this tab within 2 minutes to reclaim your seat.')
  }
  function cancelEdit(){
    $('roomEditor').hidden=true
    $('roomActions').hidden=false
    $('editRoom').setAttribute('aria-expanded','false')
  }
  function trackSettings(){
    const timed=isStage($('roomTrack').value)
    $('roomStageInfo').hidden=!timed
    // Preserve the host's unfinished circuit setup if they browse stages.
    for(const label of $('roomEditor').querySelectorAll('label')){
      if(!label.contains($('roomTrack')))label.style.display=timed?'none':''
    }
    if(!timed&&typeof RaceDesk!=='undefined')RaceDesk.syncRoom()
  }
  function stageSettings(o){
    if(isStage(o.track))Object.assign(o,Meeting.rules({...o,series:'rally'}))
    return o
  }
  function edit(){
    if(!host()||room.phase!=='lobby')return
    if(typeof RaceDesk!=='undefined')RaceDesk.edit(room)
    $('roomTrack').value=room.track
    $('roomLevel').value=room.level
    $('roomLaps').value=room.laps
    $('roomGrid').value=room.configuredGridSize??Roster.size(room.gridSize)
    $('roomNoAI').checked=!!room.noAI
    $('roomFoot').checked=!!room.footStart
    $('roomStockGrid').hidden=room.series!=='stock'
    $('roomGrid').disabled=room.series==='stock'||room.noAI
    $('roomActions').hidden=true
    $('roomEditor').hidden=false
    trackSettings()
    $('editRoom').setAttribute('aria-expanded','true')
    $('roomEditor').scrollIntoView({block:'nearest'})
  }
  function apply(){
    if(!host()||room.phase!=='lobby'||socket?.readyState!==1)return
    socket.send(JSON.stringify(stageSettings({type:'setup',...(typeof RaceDesk!=='undefined'?RaceDesk.roomOptions():{}),track:$('roomTrack').value,level:$('roomLevel').value,
      laps:Number($('roomLaps').value),gridSize:room.series==='stock'?33:Number($('roomGrid').value),
      noAI:$('roomNoAI').checked,footStart:$('roomFoot').checked})))
    cancelEdit()
  }
  function updateButtons(){
    const racing=room.phase==='race',waiting=room.phase==='waiting'
    $('endHeat').hidden=!host()||!racing
    $('endWaiting').hidden=!host()||!waiting
    $('editRoom').hidden=!host()||room.phase!=='lobby'
    $('launch').hidden=!host()||waiting||racing||present()<2
    textAt('launch',isStage(room.track)?'Start stage':'Start race')
    $('raceCode').hidden=!room.persistent
    textAt('menuCode','Room '+room.code)
    textAt('hudCode',room.code)
  }
  function showLobby(){
    if(state!=='grid')showMenu('grid',true)
    if(Garage.sheet!=='lobby')Garage.modal('lobby')
  }
  function returnToRoom(){
    if(room.phase!=='race')return showLobby()
    if(socket?.readyState!==1||returning)return
    returning=true
    socket.send(JSON.stringify({type:'return'}))
  }
  function endHeat(){
    if(!host()||room.phase==='lobby'||socket?.readyState!==1)return
    if(confirm('End this race for everyone? All drivers will return to room '+room.code+'.'))
      socket.send(JSON.stringify({type:'end'}))
  }
  function waiting(packet){
    if(started&&room?.round!==packet.round)started=false
    room=packet
    if(room.persistent){
      const hash='#room='+room.code
      if(location.hash!==hash)history.replaceState(null,'',location.pathname+location.search+hash)
      $('code').value=room.code
      $('roomTire').disabled=$('roomPod').disabled=$('roomTuner').disabled=$('roomLegend').disabled=$('chaosPick').disabled=$('editRoom').disabled=$('applyRoom').disabled=false
      notice('')
      updateButtons()
      if(room.phase==='race')return // The next message is a full snapshot.
      for(const option of stageChoices){
        option.hidden=option.disabled=room.series!=='rally'||!room.stages
        if(option.disabled&&option.selected)cancelEdit()
      }
      clearFrames()
      started=final=false;departed.clear()
      const inProgress=room.phase==='waiting'
      if(!host()||inProgress)cancelEdit()
      // Keep the finishing report visible even as the roster changes.
      // Explicit retirement puts the driver straight into the waiting room.
      if(inProgress||returning||!results())showLobby()
      returning=false
    }
    const chaos=room.series==='chaos',waiting=room.phase==='waiting'
    const grid=Roster.grid(room.drivers,room.gridSize,room.track,room.series,room.noAI?room.players:0,room.pods,room.tuners,room.legends)
    if(typeof ShiftControls!=='undefined')ShiftControls.room(grid.at(-1-room.slot),!waiting)
    if(typeof CoDriver!=='undefined')CoDriver.room(grid.at(-1-room.slot),room.track,!waiting)
    const seats=room.drivers.map((_,slot)=>{
      const car=grid.at(-1-slot)
      const name=chaos||Roster.dedicated(room.series)&&!Roster.motorsport(room.series)?car.name:(car.number==='42'?car.team:car.name)+'  ·  '+room.compounds[slot]
      const label=slot===(room.host??0)?'  ·  Host':''
      const presence=room.gone?.includes(slot)?'  ·  Left':room.away?.includes(slot)?'  ·  Reconnecting':
        room.waiting?.includes(slot)?'  ·  Waiting':''
      const historic=car.stock&&Roster.legend(car.livery)
      const model=historic?' · '+historic.year+' '+historic.model:car.kind==='pod'?' · '+Roster.pod(car.podModel).name:
        car.kind==='tuner'?' · '+Roster.tuner(car.tunerModel).name:''
      return '#'+car.number+'  '+name+model+label+presence+(room.cup?' · '+room.cup.points[slot]+' pts':'')
    })
    $('connect').hidden=true;$('waiting').hidden=false
    $('chaosLobby').hidden=!chaos||waiting
    if(chaos){
      const selected=room.drivers[room.slot]
      // An unrelated join or another driver's pick can arrive between
      // our selection and its acknowledgement. Keep the local choice.
      if(pendingRide===selected){
        Garage.rememberRide?.(selected)
        pendingRide=null
      }
      $('chaosPick').value=String(pendingRide??selected)
    }
    // A model is a per-seat preference, independent of the shared track.
    // Even in Chaos, changing ride and changing model are separate commands.
    const selected=room.pods?.[room.slot]
    if(pendingPod===selected&&pendingPod){
      Garage.rememberPod?.(selected)
      pendingPod=null
    }
    $('podLobby').hidden=!selected||waiting||grid.at(-1-room.slot).kind!=='pod'
    $('roomPod').value=pendingPod??selected??'vector'
    const tuner=room.tuners?.[room.slot]
    if(pendingTuner===tuner&&pendingTuner){
      Garage.rememberTuner?.(tuner)
      pendingTuner=null
    }
    $('tunerLobby').hidden=!tuner||waiting||grid.at(-1-room.slot).kind!=='tuner'
    $('roomTuner').value=pendingTuner??tuner??'supra'
    const legend=room.legends?.[room.slot]
    if(pendingLegend!==null&&pendingLegend===legend){
      Garage.rememberLegend?.(legend)
      pendingLegend=null
    }
    $('roomLegendChoice').hidden=legend===undefined||waiting||!grid.at(-1-room.slot).stock
    $('roomLegend').value=pendingLegend??legend??''
    const tire=room.compounds[room.slot]
    if(pendingTire?.track!==room.track||pendingTire?.compound===tire)pendingTire=null
    $('roomStageTires').hidden=!isStage(room.track)||waiting
    $('roomTire').value=pendingTire?.compound??tire
    textAt('roomSettings',description(room))
    textAt('invite',room.code)
    textAt('seatCount',present()+' / '+maxPlayers+' drivers')
    textAt('yourSeat','You #'+grid.at(-1-room.slot).number)
    textAt('seats',seats.join('\n'))
    textAt('copy','Copy link')
    textAt('leaveRoom','Leave room')
    if(!room.persistent)updateButtons()
    $('launch').disabled=starting
    if(waiting)status('Race in progress. Stay here for the next race. Leaving the room releases your seat.')
    else if(room.away?.length)status(host()&&present()>=2?'Starting now releases the seats of disconnected drivers.':'Holding a seat for a disconnected driver.')
    else if(!host())status(chaos?'Pick your ride before the host starts.':'Waiting for the host to start.')
    else if(room.players<2)status('Share the code or link. You can start as soon as one friend joins.')
    else status('Ready to race. After a drop, return to this tab within 2 minutes to reconnect.')
  }
  function join(joining){
    if(socket)return
    const code=$('code').value.trim().toUpperCase()
    if(joining&&!/^[A-Z0-9]{6}$/.test(code))return status('Enter a six-character room code.')
    if(sfx)RaceAudio.unlock()
    const opts=Garage.options()
    const packet={type:joining?'join':'create',wire:2,maxPlayers,compact:true,extras:true,stunts:true,indy:true,nord:true,sonoma:true,foot:true,karts:true,stock:true,singleClass:true,chaos:true,theft:true,combat:true,police:true,helicopter:true,football:true,code,laps:opts.laps,level:opts.level,track:opts.track,
      series:Roster.series(opts.track,opts.series),gridSize:Roster.size(opts.gridSize),driver:opts.drivers[0],compound:opts.compounds[0]}
    packet.worlds=true
    packet.motors=true
    packet.drift=true
    packet.stages=true
    if(typeof RaceDesk!=='undefined'){
      packet.meeting=true
      if(!joining)Object.assign(packet,RaceDesk.options())
    }
    packet.pod=Garage.podModel??opts.pods?.[0]??'vector'
    packet.tuner=Garage.tunerModel??opts.tuners?.[0]??'supra'
    packet.legend=Garage.legendModel??opts.legends?.[0]??''
    if(!joining&&$('noAI').checked)packet.noAI=true
    if(!joining&&typeof Timing!=='undefined'&&Timing.footStart)packet.footStart=true
    if(!joining)stageSettings(packet)
    if(joining){
      // All garages include their own tire and driver choice. Avoid
      // duplicating stock/formula fields within the 1 KiB handshake.
      packet.garages={}
      for(const choice of Roster.seriesIds)if(choice!==packet.series){
        packet.garages[choice]={driver:Garage.driverFor(choice)??undefined,compound:Garage.compoundFor(choice)}
      }
    }
    connect(packet)
  }
  function connect(packet){
    $('connect').hidden=true
    function message(msg){
      if(msg.type==='room'){
        // Reject an incompatible build on initial join. Host edits to
        // track, laps and starting mode apply to subsequent heats.
        if(msg.maxPlayers!==maxPlayers||!msg.motors||!msg.extras||!msg.recovery||!msg.solos||!msg.stunts||!msg.karts||
           !room&&packet.footStart&&!msg.footStart||!msg.gridSize||!msg.foot||
           !Roster.seriesIds.includes(msg.series)||['chaos','rally','tuner'].includes(msg.series)&&!msg.drift||
           ['chaos','tuner'].includes(msg.series)&&(!Array.isArray(msg.tuners)||msg.tuners.length!==msg.players||
             msg.tuners.some(id=>Roster.tuner(id).id!==id))||
           ['chaos','stock'].includes(msg.series)&&(!Array.isArray(msg.legends)||msg.legends.length!==msg.players||
             msg.legends.some(id=>id!==''&&(typeof id!=='string'||!Roster.legend(id))))||
           isStage(msg.track)&&(!msg.stages||msg.series!=='rally'||!msg.noAI||msg.footStart)||
           msg.series==='chaos'&&(!msg.chaos||!msg.theft||!msg.combat||!msg.police||!msg.helicopter||!msg.football)||
           packet.type==='create'&&msg.series!==packet.series)
          return lobbyError('The race server is updating. Try again in a minute.')
        waiting(msg)
      }else if(msg.type==='state')receive(msg)
      else if(msg.type==='presence'){
        room.host=msg.host;room.away=msg.away;room.gone=msg.gone;room.waiting=msg.waiting
        updateButtons()
      }else if(msg.type==='left')departed.add(msg.slot)
      else if(msg.type==='error'){
        if(!msg.retry||!room)return lobbyError(msg.message)
        $('launch').disabled=returning=starting=false
        if(Garage.sheet==='lobby')status(msg.message)
        else notice(msg.message,true)
      }
    }
    if(globalThis.RoomLink){
      socket=new RoomLink(endpoint,{message,error:lobbyError,
        status(msg){
          if(Garage.sheet==='lobby')status(msg)
          else notice(msg)
        },
        lost(){
          clearFrames()
          clearInput()
          pendingRide=pendingPod=pendingTuner=pendingLegend=pendingTire=null;returning=starting=false
          $('launch').disabled=true
          $('roomTire').disabled=$('roomPod').disabled=$('roomTuner').disabled=$('roomLegend').disabled=$('chaosPick').disabled=$('editRoom').disabled=$('applyRoom').disabled=true
        }})
      socket.connect(packet)
      return
    }
    // Older embeds use the original, single-race protocol.
    const ws=socket=new WebSocket(endpoint)
    ws.onopen=()=>{if(ws===socket)ws.send(JSON.stringify(packet))}
    ws.onmessage=e=>{if(ws===socket)message(JSON.parse(e.data))}
    ws.onclose=()=>{if(ws===socket&&!final)lobbyError('Lost the race connection. Create or join another room.')}
  }
  function lobbyError(msg){
    const resetGrid=started||results()
    stop()
    if(resetGrid)showMenu('grid')
    lobby(msg)
  }
  // The server samples the latest input at each tick. Repeat a tap until
  // the simulation acknowledges that specific attempt, even if rejected.
  function action(name,aim){
    if(!started||!latest||final||isStage(room.track)||state!=='run'||Garage.sheet||count>0||
      me.finished||me.walk?.gust||me.walk?.hit&&name!=='medic'&&!['commentator','offDuty','rolePrev','roleNext','roleUse'].includes(name)||socket?.readyState!==1)return
    if(pending){
      // A quick Next → Throw must use the acknowledged receiver, never a
      // different player or a different down. Ignore duplicate snap taps.
      if(pending.action==='receiver'&&(name==='football'||name==='snap')){
        const m=latest.cars[0].football?.match
        if(m?.qb===me.id&&m.phase===(name==='snap'?'set':'live'))
          queuedAction={name,play:m.play,at:performance.now()}
        return
      }
      // A service action can still be in flight when Exit is pressed.
      // Reuse the expiring, vehicle-bound slot. Never repeat a hook or
      // let a second tap board the truck again after dismount.
      if(name==='kart'&&pending.action==='fleetUse'&&me.walk?.kart&&me.kart?.fleet){
        queuedAction={name,serial:me.kart.serial,at:performance.now()}
        return
      }
      // Preserve a quick double jump or bailout until the launch arrives.
      // Discard it if the pilot has changed vehicles in the meantime.
      if(me.walk?.kart&&me.kart?.comet&&['jump','flip','eject','fun'].includes(pending.action)){
        if(name==='jump'&&pending.action==='jump')name='flip'
        if(name==='chute'||name==='eject'||name==='flip'&&queuedAction?.name!=='eject'){
          const {turn,throttle}=controls(name)
          queuedAction={name,serial:me.kart.serial,at:performance.now(),aim:name==='flip'?{turn,throttle}:null}
        }
        return
      }
      // A second pad can arrive before the previous one is acknowledged.
      // Keep the latest choice only, and never replay it as a tool action.
      if(me.walk?.instrument&&(Jam.isPad(pending.action)||pending.action==='use')&&
        (Jam.isPad(name)||name==='use'||name==='guitar'||name==='drums'))
        queuedAction={name,instrument:me.walk.instrument,at:performance.now()}
      return
    }
    if((name==='kart'||name==='fun')&&!room.karts)return status('Reload when the server finishes updating.')
    if(!room.crew&&['dash','flag','use','return','scoot','photo','ride'].includes(name))return
    pending={action:name,actionSeq:++actionSeq,...aim}
    send()
  }
  function send(){
    if(!started||!latest||final||socket?.readyState!==1||socket.bufferedAmount>8192)return
    const command={turn:0,throttle:0,walkX:0,walkY:0}
    if(room.theft)command.vehicleId=me.vehicleId??me.id
    const active=state==='run'&&!Garage.sheet&&!me.finished
    // A fallen driver can still radio for help. Keep movement, weapon
    // and theft inputs neutral until the server confirms recovery.
    if(active&&(me.walk?.hit||me.walk?.gust)){
      if(room.police&&controls().police)command.police=true
    }else if(active){
      const axes=controls(pending?.action)
      if(room.theft&&axes.steal)command.steal=true
      if(room.police&&axes.police)command.police=true
      if(room.combat){
        if(axes.weapon)command.weapon=axes.weapon
        if(axes.fire)command.fire=true
      }
      if(me.walk&&!me.walk.kart){
        command.walkX=axes.walkX??0;command.walkY=axes.walkY??0
        if(me.walk.instrument&&axes.jamHold)command.jamHold=true
      }else if(me.walk?.kart||!me.d.out){
        command.turn=axes.turn;command.throttle=axes.throttle
        if(!me.walk&&!me.pit&&axes.handbrake&&Drift.supports(me))command.handbrake=true
        if(!me.walk&&axes.transmission){
          command.transmission=axes.transmission
          if(axes.transmission!=='auto'){
            command.clutch=!!axes.clutch
            if(axes.shift){
              command.shift=axes.shift
              command.shiftSeq=axes.shiftSeq
              command.shiftClutch=!!axes.shiftClutch
            }
          }
        }
        // A swipe can end before its reliable command is acknowledged.
        // Repeating it must preserve the original direction.
        if(pending?.action==='flip'&&pending.turn==null){
          pending.turn=command.turn;pending.throttle=command.throttle
        }
        if(me.walk?.kart&&me.kart?.comet){
          if(axes.jet)command.jet=true
          if(axes.pitchAxis)command.pitchAxis=axes.pitchAxis
        }
        if(me.walk?.kart?me.kart?.comet||me.kart?.fleet==='helicopter':me.kind&&guestRig(me))command.boost=!!axes.boost
      }
    }
    localInput=command
    sent.set(++sequence,performance.now());sent.delete(sequence-64)
    // A stationary service selection is separate from a call for the
    // next lap. Keep resending until the authoritative crew accepts it.
    socket.send(JSON.stringify({type:'input',...command,...pending,engineOff:!!me.engineOff,seq:sequence,
      box:order?.box||null,repair:!!order?.repair,...(order?.service?{service:true}:{})}))
  }
  const specials=['energy','winded','cooldown','drift','boosting','bash']
  function clearSpecials(c){
    for(const key of specials)delete c[key]
  }
  // Each compact row corresponds to the same grid slot as its last full
  // snapshot. Keep both frames immutable for the render loop's interpolation.
  function unpack(update,base){
    if(update.cars)return update
    const cars=update.rows.map(([s,t,v,u,yaw,steer,pedal,impact,place,changes],i)=>{
      const c={...base.cars[i],...changes,s,t,v,u,yaw,steer,pedal,impact,place}
      if(changes?.trans&&base.cars[i].trans)c.trans={...base.cars[i].trans,...changes.trans}
      if(changes?.kind&&!guestRig(c))clearSpecials(c)
      return c
    })
    return {clock:update.clock,count:update.count,caution:update.caution,startDuration:base.startDuration,cars}
  }
  // Follow the sliding car and its immediate neighbours at the same time.
  // Remember the last affected snapshot even when the slide flag clears,
  // so ordinary prediction can resume without leaping forward two frames.
  const recovery=.18
  function trackSlides(){
    const sliding=latest.cars.filter(c=>c.sliding)
    if(!sliding.length&&!slideFrames.size)return
    const time=latest.clock
    if(!previous||time-previous.clock>=.15)slideFrames.clear()
    for(const c of latest.cars){
      const frame=slideFrames.get(c.id)
      if(c.finished||c.pit||c.d.out||c.walk||previous?.cars[c.id].vehicleId!==c.vehicleId)slideFrames.delete(c.id)
      else if(isStage(room.track)?c.sliding:sliding.some(b=>abs(roadGap(c,b))<16)){
        if(frame)frame.last=time
        else slideFrames.set(c.id,{first:time,last:time})
      }else if(frame&&previous.clock-frame.last>=recovery)slideFrames.delete(c.id)
    }
  }
  function receive(packet){
    if(!room)return
    const sync=!latest
    if(sync){
      if(!packet.state.cars)return
      room.phase='race'
      pendingTire=pendingTuner=pendingLegend=null
      room.round=packet.round
      if(room.persistent)updateButtons()
      reset(room.level,Math.random,{...room,online:true})
      me=cars[cars.length-1-room.slot]
    }
    const now=performance.now()
    const stamp=sent.get(packet.ack[room.slot])
    if(stamp!=null)latency+=(now-stamp-latency)*.15
    previous=latest;latest=unpack(packet.state,previous);arrived=now
    trackSlides()
    const self=latest.cars[me.id]
    if(sync){
      // A fresh baseline must precede the first input. In particular,
      // never turn the engine back on or replay a pre-drop button press.
      actionSeq=self.actionSeq||0
      sequence=Math.max(0,packet.ack[room.slot]||0)
      me.engineOff=self.engineOff;order=self.order
      clock=latest.clock
      advance(now)
      const resumeMenu=started&&state!=='run'
      started=true;starting=final=false
      if(!resumeMenu){
        Garage.modal()
        beginRace()
      }
      if(typeof ShiftControls!=='undefined')ShiftControls.resume(self.trans?.seq||0,packet.seatTransmission??self.trans?.mode)
      if(!packet.ended){
        sendLoop=setInterval(send,35);send()
      }
    }
    if(previous&&previous.cars[me.id].vehicleId!==self.vehicleId)
      order=pending=queuedAction=localInput=null
    if(pending&&self.actionSeq>=pending.actionSeq){
      const queued=queuedAction
      pending=queuedAction=null
      if(queued&&!packet.ended&&now-queued.at<400){
        const field=latest.cars[0].football
        const valid=queued.play!=null?
          field?.match?.play===queued.play&&field.match.qb===me.id&&field.ball?.owner===me.id&&
          field.match.phase===(queued.name==='snap'?'set':'live')&&!field.match.passed:
          queued.serial!=null?
          self.walk?.kart&&self.kart?.serial===queued.serial&&(self.kart.occupied||queued.name==='chute'&&self.kart.pilot):
          self.walk?.instrument===queued.instrument
        if(valid)action(queued.name,queued.aim)
      }
    }
    if(self.d.out||self.finished||self.walk||(order?.service?!Pit.editable(self.pit):!!self.pit))order=null
    if(packet.ended){final=true;clearInterval(sendLoop)}
    if(state!=='run'||self.finished||packet.ended)advance(now)
    if(self.finished&&!self.d.out&&state!=='done')showMenu('done')
    else if((packet.ended||isStage(room.track)&&self.finished)&&self.d.out&&state!=='retired')showMenu('retired')
    else if(self.d.out&&state==='paused')beginRace()
  }
  // Smooth positions between server frames. Use short bounded dead reckoning
  // for our own car, and never predict a pit, impact, finish or retirement.
  function advance(now){
    if(!latest)return
    const dt=max(0,min(.12,(now-arrived)/1000))
    const before=clock
    clock=latest.clock;count=latest.count;startDuration=latest.startDuration
    if(room.series==='stock')caution=latest.caution??null
    const elapsed=max(0,clock-before)
    // A distant pit stop or impact must not freeze prediction for everyone.
    const own=latest.cars[me.id]
    const timed=isStage(room.track)
    const contact=!timed&&latest.cars.some(c=>(c.impact>.04||c.d.out&&c.v>0)&&abs(roadGap(own,c))<16)
    // Stock cars are moving under pace control before the race clock runs.
    // Use the decreasing formation timer to pace those render frames and
    // keep input locked until the authoritative green flag arrives.
    const rolling=room.series==='stock'&&(count>0||previous?.count>0)
    const span=previous?max(.001,rolling?previous.count-count:latest.clock-previous.clock):0
    if(rolling&&count>0)count=max(.001,count-dt)
    const ahead=!final&&span>.01?min(1,dt/span,.05/span):0
    // Keep cars near a fallen driver on the same confirmed timeline. A
    // predicted nose can otherwise appear to pass through a resting body
    // several metres before the server reports the next contact.
    const fallen=latest.cars.filter(b=>b.walk?.hit&&(b.walk.outing||b.id>=latest.cars.length-room.players))
    const sameFall=(w,last)=>last?.hit&&w.rehits===last.rehits&&!final&&span<.15
    for(const next of latest.cars){
      // A handover is not a skid, a teleport or fresh body damage. Never
      // smooth, spawn debris or predict between two different machines.
      const c=cars[next.id],prior=previous?.cars[next.id]
      const transfer=c.vehicleId!==next.vehicleId
      const old=prior?.vehicleId===next.vehicleId?prior:null
      if(elapsed>0&&!transfer&&!next.rig&&next.d.broken===c.d.broken){
        for(let i=0;i<4;i++)if(c.d.tires[i]<1&&next.d.tires[i]===1)scatter(c,'wheel',i%2?1:-1,i)
        for(const zone of ['front','rear'])if(c.d[zone]<1&&next.d[zone]===1)scatter(c,'wing',1,0,zone)
        for(let i=0;i<6;i++)if(c.d.crush[i]<.42&&next.d.crush[i]>=.42){
          scatter(c,'panel',i%2?1:-1,i<2?0:2,i<2?'front':i<4?'side':'rear')
        }
        if(next.impact>.12&&next.impact>c.impact+.05)scatter(c,'spark',1)
      }
      // Keep our switch responsive while older snapshots are in flight.
      // The server owns pit handoff and all other drivers' ignitions.
      const d=c.d,engineOff=c.engineOff,kart=c.kart
      if(transfer&&!guestRig(next))clearSpecials(c)
      Object.assign(c,next)
      if(!next.moto&&c.moto)c.moto=null
      // Derive dust and audio from the same course profile locally.
      if(typeof trackSurface==='function')c.surface=next.pit?'asphalt':trackSurface(next.s)
      if(!next.trans&&c.trans)c.trans=null
      if(!next.handbrake&&c.handbrake)c.handbrake=false
      if(!next.slipAngle&&c.slipAngle)c.slipAngle=0
      if(!next.jumpZ&&c.jumpZ)c.jumpZ=c.jumpPitch=0
      if(next.football&&typeof Football!=='undefined')c.football=Football.unpack(next.football)
      if(transfer){colors[c.id]=c.color;c.tireSlip=0}
      if(c===me&&!next.pit&&!transfer&&!((room.theft||guestRig(next))&&next.walk))c.engineOff=engineOff
      // Tow limits belong to this chassis, including after a vehicle swap.
      if(d.hookStart!=null&&next.d.hookStart==null)delete d.hookStart
      if(d.cleared&&!next.d.cleared)delete d.cleared
      c.d=Object.assign(d,next.d)
      // Small, short-lived objects use at most 50 ms of prediction. Never
      // write render offsets into a previous or compact baseline snapshot.
      if(next.kart){
        const n=next.kart,prior=old?.kart
        const k=c.kart=Object.assign(kart?.serial===n.serial?kart:{},n)
        // Keep visual-only state off the compact packet baseline and
        // preserve the object identity used by chase camera, sound and skids.
        k.d={...n.d,level:c.d.level,events:[]}
        if(typeof trackSurface==='function')k.surface=n.z?'asphalt':trackSurface(n.s)
        if(prior?.serial===n.serial&&prior.park===n.park&&!n.burst&&span<.15&&abs(n.s-prior.s)<10){
          const a=n.impact||n.d.out||n.sliding?0:ahead
          k.s+=a*(n.s-prior.s);k.t+=a*(n.t-prior.t)
          k.yaw+=a*angle(n.yaw-prior.yaw)
          if(n.fleet==='helicopter'&&n.z>0&&prior.z>0){
            k.z=clamp(n.z+a*(n.z-prior.z),0,Helicopter.ceiling)
            k.pitch+=a*(n.pitch-prior.pitch);k.bank+=a*(n.bank-prior.bank)
          }
          if(n.comet&&n.z>0&&prior.z>0)k.z=clamp(n.z+a*(n.z-prior.z),0,n.park?25:5.5)
          if(!k.park&&elapsed&&n.impact>.12&&n.impact>prior.impact+.05)scatter(k,'spark',1)
        }
        if(!k.park&&elapsed>0&&k.fleet!=='helicopter')Skid.step(k,elapsed,k.pedal,clock)
      }
      if(next.rockets?.pop===-1&&old?.rockets?.pop===-1&&next.rockets.age>old.rockets.age){
        const r=c.rockets={...next.rockets}
        r.s+=ahead*(r.s-old.rockets.s);r.t+=ahead*(r.t-old.rockets.t)
      }
      if(next.midway?.ball){
        const ball=next.midway.ball,last=old?.midway?.ball
        if(last&&!!ball.park===!!last.park&&ball.pop===last.pop&&ball.hits===last.hits&&ball.age>last.age&&abs(ball.s-last.s)<3&&abs(ball.t-last.t)<3){
          const b={...ball}
          for(const key of ['s','t','z','spin'])b[key]+=ahead*(ball[key]-last[key])
          c.midway={...next.midway,ball:b}
        }
      }
      if(next.helmet){
        const h=c.helmet={...next.helmet},prior=old?.helmet
        if(prior&&h.z>0&&h.age>prior.age){
          h.s+=ahead*(h.s-prior.s);h.t+=ahead*(h.t-prior.t)
          h.z=max(0,h.z+ahead*(h.z-prior.z))
          h.angle+=ahead*angle(h.angle-prior.angle)
        }
      }
      if(next.walk){
        // A driver can walk after retiring. Never extrapolate a vault,
        // contact, or a change of side across the barrier.
        const w=c.walk={...next.walk},last=old?.walk
        const returning=w.gust&&last?.gust&&!final&&span<.15&&
          w.gust.startS===last.gust.startS&&w.gust.age>last.gust.age
        if(w.kart&&c.kart){
          w.s=c.kart.s;w.t=c.kart.t;w.yaw=c.kart.yaw;w.speed=c.kart.v;w.z=c.kart.z||0
        }else if(last&&!last.kart&&!final&&!w.gust&&!last.gust&&!w.hit&&!last.hit&&!w.jump&&!last.jump&&w.safe===last.safe&&
            abs(w.s-last.s)<2&&abs(w.t-last.t)<2){
          w.s+=ahead*(w.s-last.s);w.t+=ahead*(w.t-last.t)
          w.stride+=ahead*angle(w.stride-last.stride)
        }else if(returning||w.hit&&sameFall(w,last)){
          // Render the tumble one frame behind. Interpolate only confirmed
          // motion so a bounce cannot carry a driver through the guardrail.
          const back=1-ahead
          if(returning)w.gust={...w.gust,age:w.gust.age+back*(last.gust.age-w.gust.age)}
          for(const key of ['s','t','fall','z','tip'])w[key]+=back*(last[key]-w[key])
          if(w.bones&&last.bones)w.bones=w.bones.map((v,i)=>v+back*(last.bones[i]-v))
          if(w.gear&&w.gear.length===last.gear?.length)w.gear=w.gear.map((item,i)=>{
            const p=last.gear[i],d={...item}
            for(const key of ['s','t','z'])d[key]+=back*(p[key]-d[key])
            for(const key of ['yaw','roll'])d[key]+=back*angle(p[key]-d[key])
            return d
          })
          w.twist+=back*angle(last.twist-w.twist)
          w.yaw+=back*angle(last.yaw-w.yaw)
        }
      }else if(fallen.some(b=>abs(roadGap(next,b.walk))<13)){
        if(old&&abs(next.s-old.s)<16&&fallen.every(b=>sameFall(b.walk,previous.cars[b.id].walk))){
          c.s+=(1-ahead)*(old.s-next.s);c.t+=(1-ahead)*(old.t-next.t)
          c.yaw+=(1-ahead)*angle(old.yaw-next.yaw)
        }
      }else if(old&&(count<=0||rolling)&&!c.finished&&!c.d.out&&!c.pit&&!old.pit&&abs(next.s-old.s)<16&&span>.01){
        // Use one time for the whole field so that overtakes cannot show
        // cars a car-length apart from their real contact point.
        const predict=!contact&&c.impact<.04&&old.impact<.04&&next.reverse===old.reverse
        let a=predict?min(1.6,min(.07,dt+latency*.0002)/span):0
        const slide=slideFrames.get(c.id)
        if(slide){
          // Accept the first impact pose immediately. Then only interpolate
          // confirmed motion, including a reversal or a turn through ±π.
          const back=slide.first===clock?0:min(1,dt/span)-1
          const u=slide.last===clock?0:clamp((previous.clock-slide.last+dt)/recovery,0,1)
          a=final?0:back+(a-back)*u*u*(3-2*u)
          c.u+=min(0,a)*(next.u-old.u)
        }
        c.s+=a*(next.s-old.s);c.t+=a*(next.t-old.t)
        if(timed)c.s=clamp(c.s,-5,L)
        c.yaw+=a*angle(next.yaw-old.yaw)
        if(next.moto?.rider&&old.moto?.rider&&next.moto.crash===old.moto.crash){
          const w=next.moto.rider,last=old.moto.rider
          const u=clamp(a,-1,0)
          c.moto={...next.moto,rider:{s:w.s+u*(w.s-last.s),t:w.t+u*(w.t-last.t),
            z:w.z+u*(w.z-last.z),yaw:w.yaw+u*angle(w.yaw-last.yaw)}}
        }
        if(next.jumpZ>0&&old.jumpZ>0){
          c.jumpZ=max(0,next.jumpZ+a*(next.jumpZ-old.jumpZ))
          c.jumpPitch=(next.jumpPitch||0)+a*((next.jumpPitch||0)-(old.jumpPitch||0))
        }
        if(predict&&c===me&&localInput)c.steer+=.45*(localInput.turn-c.steer)
      }
      if(elapsed>0)Skid.step(c,elapsed,c.pedal,clock)
    }
    // A passenger shares the interpolated pose of the driver. Avoid
    // a second camera timeline when the carrier accelerates or spins.
    for(const rider of cars)if(rider.walk?.ride!=null){
      const carrier=cars[rider.walk.ride]
      rider.walk.s=carrier.s;rider.walk.t=carrier.t;rider.walk.yaw=carrier.yaw;rider.walk.speed=carrier.v
    }
    if(elapsed>0){
      particlesStep(min(.1,elapsed))
      const prior=previous?.cars[me.id]
      impactPulse=me.vehicleId===prior?.vehicleId&&me.impact>0&&me.impact>(prior?.impact||0)?me.impact:0
      if(me.walk?.kart&&me.kart.impact>(prior?.kart?.impact||0))impactPulse=me.kart.impact
      if(me.walk?.hit&&me.walk.rehits!==prior?.walk?.rehits)impactPulse=.12+.28*abs(me.walk.roll)
    }
  }
  function activity(c){
    if(c.finished&&!c.d.out)return 'finished'
    if(room.away?.includes(c.slot))return 'reconnecting'
    if(room.waiting?.includes(c.slot))return 'in room'
    if(room.gone?.includes(c.slot)||departed.has(c.slot)||c.d.out==='Disconnected')return 'left'
    if(isStage(room.track))return c.d.out?'DNF':Math.floor(100*clamp(c.s/L,0,.999))+'%'
    const w=c.walk,compact=room.players>2
    if(w?.hit)return c.recovery?.by!=null?'getting up':c.recovery?.truck?'medic called':'down'
    if(w?.theft)return w.theft.phase==='pull'?'hijacking':w.theft.phase==='wire'?'hotwiring':'taking a ride'
    if(c.rescue?.reviving!=null)return 'reviving'
    if(!w)return c.d.out?'retired':c.pit?'in pits':'P'+c.place
    if(w.ride===me.id)return compact?'with you':'riding with you'
    if(c.rescue?.drag!=null)return 'rescuing'
    if(c.rescue?.by!=null)return 'rescued'
    if(c.rescue?.spray)return 'spraying'
    if(w.instrument)return w.phrase?(w.instrument==='guitar'?'solo':'fill'):w.instrument
    if(w.kart&&c.kart?.fleet)return Fleet.name(c.kart)
    if(w.chute)return 'gliding'
    if(w.invasion)return 'invading'
    if(w.kart&&c.kart?.park)return 'stunt park'
    if(w.kart&&c.kart?.comet)return c.kart.z>.4?'flying':'Comet'
    if(w.kart)return compact?'kart':'go-karting'
    if(w.scoot)return c.stock?'cooler':'stool'
    if(w.camera)return compact?'photos':'taking photos'
    if(w.work)return compact?'repairs':'on repairs'
    if(w.flag)return compact?'yellow':'waving yellow'
    if(w.kit)return compact?'supplies':'has supplies'
    return 'on foot'
  }
  function hud(){
    $('netInfo').hidden=false
    let line='You #'+me.number,shown=1
    for(let slot=0;slot<room.players;slot++)if(slot!==room.slot){
      const other=cars.at(-1-slot)
      const wanted=other.law?.stars?' ★'+other.law.stars:''
      line+=(shown++===2?'\n':'  ·  ')+'#'+other.number+wanted+' '+activity(other)
    }
    textAt('netInfo',line)
  }
  function init(){
    $('onlineBtn').onclick=()=>lobby()
    $('createRoom').onclick=()=>join(false)
    $('joinRoom').onclick=()=>join(true)
    $('code').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();join(true)}}
    $('leaveRoom').onclick=leave
    $('chaosPick').onchange=()=>{
      if(room?.series!=='chaos'||started||socket?.readyState!==1)return
      const driver=Number($('chaosPick').value)
      if(!Roster.valid(driver,room.track,'chaos')||driver===(pendingRide??room.drivers[room.slot]))return
      pendingRide=driver
      socket.send(JSON.stringify({type:'ride',driver,compound:Garage.compoundFor('chaos',driver)}))
    }
    $('roomPod').onchange=()=>{
      if(!room?.pods||room.phase!=='lobby'||socket?.readyState!==1)return
      const pod=$('roomPod').value
      if(Roster.pod(pod).id!==pod||pod===(pendingPod??room.pods[room.slot]))return
      pendingPod=pod
      socket.send(JSON.stringify({type:'pod',pod}))
    }
    $('roomTuner').onchange=()=>{
      if(!room?.tuners||started||room.phase==='waiting'||socket?.readyState!==1)return
      const tuner=$('roomTuner').value
      if(Roster.tuner(tuner).id!==tuner||tuner===(pendingTuner??room.tuners[room.slot]))return
      pendingTuner=tuner
      socket.send(JSON.stringify({type:'tuner',tuner}))
    }
    $('roomLegend').onchange=()=>{
      if(!room?.legends||started||room.phase==='waiting'||socket?.readyState!==1)return
      const legend=$('roomLegend').value
      if(legend&&!Roster.legend(legend)||legend===(pendingLegend??room.legends[room.slot]))return
      pendingLegend=legend
      socket.send(JSON.stringify({type:'legend',legend}))
    }
    $('roomTire').onchange=()=>{
      if(!room||started||!isStage(room.track)||socket?.readyState!==1)return
      pendingTire={track:room.track,compound:$('roomTire').value}
      socket.send(JSON.stringify({type:'stageTire',...pendingTire}))
    }
    $('launch').onclick=()=>{
      if(!host()||present()<2||$('launch').disabled||socket?.readyState!==1)return
      $('launch').disabled=starting=true
      socket.send(JSON.stringify({type:'start'}))
    }
    $('editRoom').onclick=edit
    $('cancelRoom').onclick=cancelEdit
    $('applyRoom').onclick=apply
    $('roomTrack').onchange=trackSettings
    $('roomNoAI').onchange=()=>{$('roomGrid').disabled=room.series==='stock'||$('roomNoAI').checked}
    $('endHeat').onclick=$('endWaiting').onclick=endHeat
    $('exitRoom').onclick=leave
    $('raceCode').onclick=$('menuCode').onclick=async()=>{
      const code=room?.code
      if(!code)return
      try{await navigator.clipboard.writeText(code);notice('Room code copied',true)}
      catch{notice('Room code '+code,true)}
    }
    $('copy').onclick=async()=>{
      if(!room)return
      const link=location.origin+location.pathname+'?series='+room.series+'&track='+room.track+(room.footStart?'&mode=foot':'')+'#room='+room.code
      try{await navigator.clipboard.writeText(link);textAt('copy','Copied')}
      catch{status('Share room code '+room.code+' or this link: '+link)}
    }
    function invitation(){
      const invite=location.hash.match(/^#room=([A-Z0-9]{6})$/i)
      if(!invite)return
      $('code').value=invite[1]
      lobby('Your room code is filled in. Tap Join for an open seat. To resume a race, return to your original tab.')
    }
    if(globalThis.RoomLink){
      for(const [id,tire] of Object.entries(Strategy.compounds))$('roomTire').add(new Option(tire.name,id))
      for(const [field,key] of [['roomTrack','track'],['roomLaps','laps'],['roomGrid','grid'],['roomLevel','level']]){
        for(const button of document.querySelectorAll('button[data-'+key+']')){
          const value=button.dataset[key]
          const label=key==='track'?button.querySelector('span').firstChild.textContent:key==='level'?button.textContent:value
          $(field).add(new Option(label,value))
        }
      }
      for(const button of document.querySelectorAll('button[data-stage]')){
        const id=button.dataset.stage
        const option=new Option(Garage.label(id)+' · Stage',id)
        $('roomTrack').add(option)
        stageChoices.push(option)
      }
      const saved=RoomLink.saved(endpoint)
      const invite=location.hash.match(/^#room=([A-Z0-9]{6})$/i)
      if(saved&&(!invite||invite[1].toUpperCase()===saved)){
        lobby()
        $('code').value=saved
        connect({type:'resume',code:saved})
      }else invitation()
    }else invitation()
    // Opening an invite for the current track can change only the hash.
    // Never let that interrupt an active connection or a solo race.
    if(typeof window!=='undefined')window.addEventListener('hashchange',()=>{
      if(state==='grid'&&!socket&&(!Garage.sheet||Garage.sheet==='lobby'))invitation()
    })
  }
  return {init,leave,stop,hud,advance,action,returnToRoom,cancelEdit,get inRoom(){return !!room?.persistent},
    get active(){return started},get ended(){return final},get order(){return order},set order(v){order=room&&isStage(room.track)?null:v}}
})()
