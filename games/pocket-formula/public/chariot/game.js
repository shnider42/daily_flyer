'use strict'
;(()=>{
  const $=id=>document.getElementById(id)
  const all=sel=>[...document.querySelectorAll(sel)]
  const {min,max,abs,floor,round}=Math
  const {teams,LENGTH,STRAIGHT,RADIUS}=CircusRace
  const clamp=v=>max(0,min(1,v))
  const storage='dfe.chariot.v1.'
  function load(key){
    try{return JSON.parse(localStorage.getItem(storage+key))}catch{return null}
  }
  function write(key,value){
    try{localStorage.setItem(storage+key,JSON.stringify(value))}catch{}
  }
  const saved=load('setup')||{}
  const valid=(k,list,base)=>list.includes(saved[k])?saved[k]:base
  const levels=['easy','normal','hard'],views=['Chase','Close','High'],quality=['Auto','Low','High']
  const opts={
    footStart:saved.footStart===true,laps:valid('laps',[1,3,7],3),team:valid('team',teams.map((_,i)=>i),0),
    difficulty:valid('difficulty',levels,'normal'),camera:valid('camera',views,'Chase'),
    detail:valid('detail',quality,'Auto'),blood:saved.blood!==false,
    shake:saved.shake??!matchMedia('(prefers-reduced-motion: reduce)').matches,muted:!!saved.muted,
    mix:{master:.8,team:1,rivals:.8,crowd:.85,horns:.9,impact:1}
  }
  for(const k in opts.mix)if(Number.isFinite(saved.mix?.[k]))opts.mix[k]=clamp(saved.mix[k])
  const sound=new CircusAudio()
  let phase='home',dialog='',state,arena,count,acc,last,after,notice=0,noticePriority=0
  let zoom=Cockpit.magnification(100),showMap=true,resumeOnClose=false
  let touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches
  let pad=null,previous=[],usePad=false,padInput=null,impulse=0
  const keys=new Set(),pointers=new Map()
  function clock(t){
    const cs=floor(t*100)
    return floor(cs/6000)+':'+String(floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0')
  }
  function text(id,value){
    const el=$(id)
    if(el.textContent!==value)el.textContent=value
  }
  const bestKey=()=>[opts.footStart?'footBest':'best',opts.difficulty,opts.laps].join('.')
  function apply(){
    const current=teams[opts.team]
    text('driver',current.name)
    $('driver').style.setProperty('--team',current.color)
    for(const name of ['laps','difficulty']){
      for(const b of all('#'+name+' button'))b.setAttribute('aria-pressed',b.dataset.value===String(opts[name]))
    }
    for(const b of all('#footStart button'))b.setAttribute('aria-pressed',String((b.dataset.value==='foot')===opts.footStart))
    const best=load(bestKey())
    text('best',(opts.laps*LENGTH/1000).toFixed(2)+' km  ·  '+(best?'Best '+clock(best):'8 teams'))
    text('detail','Detail · '+opts.detail)
    text('camera','View · '+opts.camera)
    text('gore','Blood · '+(opts.blood?'On':'Off'))
    text('shake','Shake · '+(opts.shake?'On':'Off'))
    $('sound').classList.toggle('muted',opts.muted||!opts.mix.master)
    $('sound').setAttribute('aria-pressed',String(!opts.muted&&!!opts.mix.master))
    text('mute',opts.muted||!opts.mix.master?'Enable sound':'Mute sound')
    sound.setMix({...opts.mix,master:opts.muted?0:opts.mix.master})
    write('setup',opts)
  }
  let action=null,stickId=null,stickX=0,stickY=0
  const stick=$('stick')
  let rein=0,pace=0
  const wide=Cockpit.bindWide?.($('touch'),{
    allowed:()=>touch&&phase==='race'&&!state.done&&!following&&!state.player.walk,
    change(x,y){rein=x;pace=y},
    gas:'Surge',brake:'Rein in'
  })
  function hints(){
    $('hud').classList.toggle('touch',touch)
    $('game').classList.toggle('usingPad',usePad)
    const key=i=>PadInput.keyName(pad,i)
    const drive=[[usePad?'Stick':'A/D','Steer'],[usePad?key(7):'W','Surge'],[usePad?key(6):'S','Rein in'],[usePad?key(4)+'/'+key(5):'Q/E','Bash']]
    const foot=[[usePad?'Stick':'WASD','Run'],[usePad?key(7):'Shift','Sprint'],[usePad?key(0):'Space','Roll'],[usePad?key(2):'F','Board']]
    const riding=Cockpit.prefs.layout==='wide'?'Slide to steer. Push up to surge, down to rein in.':'Hold an arrow to steer. Bash a rival alongside you.'
    text('tip',touch?(opts.footStart?'Run forward to your team and tap Get in.':riding):
      (opts.footStart?foot:drive).map(pair=>pair.join(' ')).join('  ·  '))
    $('keys').replaceChildren(...(walking?foot:drive).map(([shortcut,label])=>{
      const el=document.createElement('span'),kbd=document.createElement('kbd')
      kbd.textContent=shortcut
      el.append(kbd,label)
      return el
    }))
    for(const [id,label] of Object.entries(usePad?{view:key(3),sound:'',controls:'D-pad →',pause:key(9)}:
      {view:'C',sound:'M',controls:'I',pause:'Esc'}))$(id).querySelector('kbd').textContent=label
  }
  function resetStick(){
    stickId=null;stickX=stickY=0
    stick.firstElementChild.style.transform=''
  }
  function clear(){
    keys.clear();pointers.clear();impulse=0;padInput=null;action=null;resetStick()
    wide?.clear()
    for(const b of all('.held'))b.classList.remove('held')
  }
  function panel(id=''){
    dialog=id
    $('shade').hidden=!id
    $('home').inert=$('hud').inert=!!id
    for(const el of all('#shade > section'))el.hidden=el.id!==id
    if(id)$(id).scrollTop=0
    if(id==='guide')$('guide').querySelector('div[id]:not([hidden])').scrollTop=0
    document.activeElement?.blur()
    clear()
  }
  let shared=false,following=null,walking=false,repairHint=false
  function status(message){
    if(dialog==='lobby')text('connection',message)
    else{
      text('retryStatus',message)
      $('retryStatus').hidden=false
    }
  }
  const net=new CircusOnline({
    room:waiting,start,status,
    lost(){
      clear()
      if(dialog==='confirm')back()
      if(net.room)roomControls(net.room)
      status('Reconnecting to your room…')
    },
    resumed(){
      clear()
      $('retryStatus').hidden=true
      roomControls(net.room)
      say('Reconnected',1.5,3)
    },
    presence(room){
      if(room.phase==='waiting')return waiting(room)
      if(net.host&&$('endRace').hidden)say('You are now the host',2,3)
      roomControls(room)
    },
    error(message,retry){
      if(retry&&net.active){
        if(dialog==='confirm')back()
        if(phase==='race')return say(message,2,3)
        status(message)
        setTimeout(()=>{if(net.connected&&$('retryStatus').textContent===message)$('retryStatus').hidden=true},2500)
        return
      }
      if(retry)waiting(net.room)
      else lobby($('roomCode').value)
      text('connection',message)
    },
    left(slot){
      const driver=teams[net.room.teams[slot]]
      if(driver)say(driver.name+' left the race',1.7,3)
    }
  })
  function clearInvite(){
    if(location.hash.startsWith('#room='))history.replaceState(null,'',location.pathname+location.search)
  }
  function showMenu(id){
    shared=false;following=null;phase='home'
    if(Cockpit.isOpen)Cockpit.close()
    sound.pause(true)
    $('home').hidden=false
    $('hud').hidden=true
    panel(id)
  }
  function home(){
    net.stop()
    $('retryStatus').hidden=true
    showMenu();apply();hints()
    clearInvite()
  }
  function rules({laps,difficulty,footStart}){
    const rivals=['Novice','Fierce','Ruthless'][levels.indexOf(difficulty)]
    return (footStart?'Foot start':'Mounted')+'  ·  '+laps+(laps===1?' lap':' laps')+'  ·  '+rivals+' AI'
  }
  function lobby(code=''){
    home();panel('lobby')
    $('roomSetup').hidden=false
    $('waiting').hidden=true
    $('hostRoom').disabled=$('joinRoom').disabled=$('roomCode').disabled=false
    text('lobbyTitle',code?'Join a friend':'Multiplayer')
    text('raceSummary',teams[opts.team].name+'  /  '+rules(opts))
    text('connection',code?'Join with the code below. The host sets the race rules.':'Private room  ·  AI fills open seats')
    text('leaveRoom','Back')
    $('roomCode').value=code
    if(code)$('joinRoom').focus()
  }
  function connect(join,resume=false){
    const code=join?$('roomCode').value.trim().toUpperCase():''
    if(join&&!/^[A-Z0-9]{6}$/.test(code)){
      text('connection','Enter the six characters from your invitation.')
      $('roomCode').focus();return
    }
    if(!resume)sound.unlock()
    $('hostRoom').disabled=$('joinRoom').disabled=$('roomCode').disabled=true
    net.connect(opts,code,resume)
  }
  function roomControls(room){
    const busy=!net.connected||net.syncing
    const racing=room.phase==='waiting'
    $('endRace').hidden=!room.persistent||!net.host
    $('returnRoom').hidden=!room.persistent
    $('endWaiting').hidden=!racing||!net.host
    $('launch').hidden=!net.host||racing
    $('launch').disabled=busy||net.players<2||net.launching
    $('editRoom').hidden=!room.persistent||!net.host||racing
    for(const id of ['retire','returnRoom','endRace','endWaiting','editRoom','saveRoom'])$(id).disabled=busy
  }
  function waiting(room){
    const hash='#room='+room.code
    if(location.hash!==hash)history.replaceState(null,'',hash)
    $('roomCode').value=room.code
    for(const id of ['invite','liveCode','pauseCode','resultCode'])text(id,room.code)
    $('liveStatus').setAttribute('aria-label','Copy invite for room '+room.code)
    roomControls(room)
    if(room.phase==='race')return
    $('retryStatus').hidden=true
    const racing=room.phase==='waiting'
    $('roomSetup').hidden=true
    $('waiting').hidden=false
    text('lobbyTitle',racing?'Race in progress':'Race room')
    text('roomRules',rules(room))
    text('leaveRoom','Leave room')
    const order=[...room.teams,...teams.map((_,id)=>id).filter(id=>!room.teams.includes(id))]
    $('roster').replaceChildren(...order.map((id,i)=>{
      const row=document.createElement('div'),tag=document.createElement('small')
      row.style.setProperty('--tone',teams[id].color)
      row.textContent=teams[id].name
      const vacant=i>=room.players||room.gone?.includes(i)
      row.classList.toggle('mine',i===room.slot)
      row.classList.toggle('vacant',!!vacant)
      const role=i===(room.host??0)?'Host':''
      tag.textContent=vacant?'AI':room.away?.includes(i)?'Away':
        i===room.slot?(role?'Host · You':'You'):role||(racing?(room.waiting?.includes(i)?'Waiting':'Racing'):'Player')
      row.append(tag)
      return row
    }))
    text('connection',net.players+'/8 online  ·  '+(racing?'Waiting for the next race':
      !net.host?'Waiting for host':net.players<2?'Invite a friend to start':
      room.away?.length?'Starting frees the seats of away drivers.':'Ready to race'))
    // A finish is followed immediately by the next lobby. Keep standings
    // visible until this driver returns or the host starts the next race.
    if(shared&&state.done&&phase!=='results')results()
    if(phase==='results'||dialog==='lobby'||dialog==='roomOptions'&&net.host&&!racing)return
    showMenu('lobby')
  }
  $('editRoom').onclick=()=>{
    const choices=$('roomChoices')
    choices.replaceChildren()
    for(const key of ['footStart','laps','difficulty']){
      const row=$(key).cloneNode(true)
      row.id='room-'+key
      const selected=key==='footStart'?(net.room.footStart?'foot':'mounted'):String(net.room[key])
      for(const button of row.querySelectorAll('button')){
        button.setAttribute('aria-pressed',button.dataset.value===selected)
        button.onclick=()=>{
          for(const item of row.querySelectorAll('button'))item.setAttribute('aria-pressed',item===button)
        }
      }
      choices.append(row)
    }
    panel('roomOptions')
  }
  $('saveRoom').onclick=()=>{
    const get=key=>$('room-'+key).querySelector('[aria-pressed=true]').dataset.value
    if(net.host&&net.command('setup',{footStart:get('footStart')==='foot',laps:Number(get('laps')),difficulty:get('difficulty')}))
      panel('lobby')
  }
  $('multi').onclick=()=>lobby()
  $('hostRoom').onclick=()=>connect(false)
  $('joinRoom').onclick=()=>connect(true)
  $('roomCode').oninput=e=>{e.target.value=e.target.value.toUpperCase().replace(/[^0-9A-Z]/g,'')}
  $('roomCode').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('joinRoom').click()}}
  for(const button of all('[data-copy],#liveStatus'))button.onclick=async()=>{
    const {code}=net.room
    const url=location.origin+location.pathname+'#room='+code
    let message
    try{await navigator.clipboard.writeText(url);message='Invite copied'}
    catch{message='Link in address bar'}
    if(net.room?.code!==code)return
    if(button.id==='liveStatus')say(message,1.6,3)
    else{
      button.textContent=message
      setTimeout(()=>{button.textContent='Copy invite'},2000)
    }
  }
  $('launch').onclick=()=>{
    sound.unlock()
    if(net.start()){$('launch').disabled=true;text('connection','Starting…')}
  }
  $('leaveRoom').onclick=home
  function start(remote,initial=3){
    shared=!!remote
    if(shared)roomControls(net.room)
    else net.stop()
    following=null;walking=false;repairHint=false
    panel()
    $('retryStatus').hidden=true
    if(!shared)clearInvite()
    sound.unlock();sound.pause(false)
    if(!arena)arena=new CircusArena($('arena'),opts)
    else arena.reset()
    arena.zoom=zoom
    state=remote||CircusRace.create({...opts,foot:true})
    phase='race';count=initial;acc=0;last=0;after=0;notice=0;noticePriority=0
    $('home').hidden=true
    $('hud').hidden=false
    $('liveStatus').hidden=!shared
    $('onlinePause').hidden=$('sharedPause').hidden=!shared
    $('localPause').hidden=$('raceProgress').hidden=shared
    text('exitLabel',shared?'Room actions':'Leave this race')
    text('pauseTitle',shared?'Race menu':'Race paused')
    $('pause').title=shared?'Race menu (Esc)':'Pause (Esc)'
    $('pause').setAttribute('aria-label',$('pause').title)
    text('announcement','')
    if(count>0)sound.event({type:'countdown',count:Math.ceil(count)},state)
    hints();display()
    arena.draw(state,0)
  }
  function pause(){
    if(phase!=='race'||state.done)return
    if(shared){
      net.advance(null)
      $('retire').hidden=state.player.out||state.player.finished||count>0
    }else text('raceProgress',[state.player.name,'Place '+$('place').textContent,$('lap').textContent,$('clock').textContent].join('  ·  '))
    phase='paused';sound.pause(true);panel('paused')
  }
  function resume(){
    panel();phase='race';sound.unlock();sound.pause(false);last=0
  }
  function returnToRoom(){
    if(net.room?.persistent)showMenu('lobby')
    else lobby()
  }
  let opener
  function back(){
    if(['settings','guide','circuits'].includes(dialog)){
      panel(phase==='paused'?'paused':'')
      opener?.focus({preventScroll:true})
    }
    else if(dialog==='roomOptions'||dialog==='confirm'&&phase==='home')panel('lobby')
    else if(dialog==='confirm')panel('paused')
    else if(phase==='paused')resume()
    else if(phase==='results'&&shared)returnToRoom()
    else if(dialog==='lobby'&&net.room)leaveRoom()
    else if(phase==='results'||dialog==='lobby')home()
    else pause()
  }
  function confirmExit(label,consequence,accept){
    text('confirmTitle',label+'?')
    text('consequence',consequence)
    text('cancelLeave','Go back')
    text('confirmLeave',label)
    $('confirmLeave').onclick=accept
    panel('confirm')
  }
  function leaveRoom(){
    confirmExit('Leave room',net.host?'Another driver can take over as host. You give up your seat.':'You give up your seat in this room.',home)
  }
  $('cancelLeave').onclick=back
  $('retire').onclick=()=>confirmExit('Retire & watch','Your run ends here. You can follow the other drivers to the finish.',()=>{
    resume();action='retire'
  })
  $('quitRoom').onclick=leaveRoom
  $('returnRoom').onclick=()=>{
    const leave=()=>net.command('return')
    if(state.player.out||state.player.finished)return leave()
    confirmExit('Return to room','Your run ends here. You keep your seat for the next race.',leave)
  }
  $('endRace').onclick=$('endWaiting').onclick=()=>{
    confirmExit('End race','Everyone returns to this room. The room code stays the same.',()=>net.command('end'))
  }
  function watch(next=false){
    const p=state.player
    if(!shared||!(p.out||p.finished))return
    if(state.done)return
    const options=state.racers.filter(r=>!r.out&&!r.finished).sort((a,b)=>b.human-a.human||a.id-b.id)
    $('watchNext').hidden=options.length<2
    if(!options.includes(following)||(next&&options.length>1)){
      following=options[(options.indexOf(following)+1)%options.length]||null
      arena.reset()
      clear()
    }
  }
  $('watchNext').onclick=()=>watch(true)
  function viewState(){return following?{...state,player:following}:state}
  function results(){
    phase='results'
    if(Cockpit.isOpen)Cockpit.close()
    sound.pause(true)
    $('hud').hidden=true
    panel('results')
    const p=state.player,best=load(bestKey())
    const record=!shared&&p.finished&&(!best||p.finishTime<best)
    if(record)write(bestKey(),p.finishTime)
    $('resultInvite').hidden=!shared
    text('raceAgain',shared?'Return to room':'Race again')
    text('resultExit',shared?'Leave room':'Race setup')
    const timedOut=state.expired&&p.retired&&p.wreckTime>=state.time-1/90
    text('verdict',p.name+'  /  '+(timedOut?'Time limit':p.out?'Out':record?'Personal best':p.finished?'Finish':'Time limit'))
    text('resultName',timedOut?'Time up':p.retired?'Retired':p.out?'Chariot destroyed':!p.finished?'Time up':p.place===1?'Victory':'Place '+p.place+' of 8')
    const stats=[clock(p.finishTime||p.wreckTime||state.time),p.kills+' rival'+(p.kills===1?'':'s')+' wrecked']
    if(p.bestLap)stats.push('Best lap '+clock(p.bestLap))
    text('resultDetails',stats.join('  ·  '))
    const most=max(...state.racers.map(r=>r.laurels||0))
    const standings=$('standings')
    standings.classList.toggle('laurels',most>0)
    const rows=state.racers.slice().sort((a,b)=>a.place-b.place).map(r=>{
      const row=document.createElement('div')
      if(r===p)row.className='mine'
      else if(shared&&r.human){
        row.className='human';row.style.setProperty('--tone',r.color)
      }
      const score=r.retired?'Retired':r.out?'Wrecked':r.finished?clock(r.finishTime):'Lap '+(floor(r.s/LENGTH)+1)+(shared?' · DNF':'')
      const values=[r.place,r.name+(r===p?' (you)':shared&&r.human?' •':''),score]
      if(most)values.splice(2,0,r.laurels||0)
      for(const value of values){
        const cell=document.createElement('span')
        cell.textContent=value;row.append(cell)
      }
      if(most&&most===r.laurels)row.children[2].className='bestHaul'
      return row
    })
    if(most){
      const header=document.createElement('div')
      header.innerHTML='<span>#</span><span>Driver</span><span>Laurels</span><span>Race</span>'
      rows.unshift(header)
    }
    standings.replaceChildren(...rows)
  }
  function say(msg,seconds=1.1,priority=1){
    if(notice>0&&priority<noticePriority)return
    text('announcement',msg)
    notice=seconds;noticePriority=priority
  }
  function cycleCamera(){
    opts.camera=views[(views.indexOf(opts.camera)+1)%views.length]
    apply()
    if(phase==='race')say(opts.camera+' view')
  }
  function mute(){
    opts.muted=!opts.muted&&!!opts.mix.master
    if(!opts.muted&&!opts.mix.master){opts.mix.master=.78;refreshMix()}
    sound.unlock();apply()
  }
  function event(e){
    sound.event(e,viewState())
    arena.event(e,viewState())
    const r=state.racers[e.id],p=state.player
    if(e.type==='wreck')say(r===p?(p.broken?'Wrecked · Get to the right wall':'Chariot destroyed'):e.other===p.id?'You wrecked '+r.name:r.name+' wrecked',1.5,r===p?5:3)
    if(r===p){
      if(e.type==='harness')say('Horse loose · Bank a laurel',1.8,4)
      if(e.type==='wheel')say('Wheel lost · Bank a laurel',1.8,4)
      if(e.type==='eject')say('Thrown clear · Catch your team!',1.8,5)
      if(e.type==='trample')say('Trampled!',.85,4)
      if((e.type==='enter'||e.type==='cancel')&&noticePriority<3)notice=0
      if(e.type==='reserve')say('Last team · Make it count',1.5,5)
    }
    if(r===(following||p)){
      if(e.type==='grab')say('Laurel taken · Run back!',1,3)
      if(e.type==='steal')say('Stolen from '+teams[e.other].name,1,3)
      if(e.type==='drop')say('Laurel dropped',1,3)
      if(e.type==='bank'){
        const hp=round(e.healed)
        say('Laurel banked · '+(hp>0?'+'+hp+' health':'Full stamina'),1.6,4)
      }
    }else if(e.type==='steal'&&e.other===p.id)say(r.name+' stole your laurel!',1.2,4)
    if(e.type==='lap'&&r===p)say((floor(p.s/LENGTH)+1===state.laps?'Final lap':'Lap '+(floor(p.s/LENGTH)+1))+'  ·  '+clock(r.lastLap),1.8,4)
    if(e.type==='debris'&&r===p)say('Wreck hit',1,2)
    if(e.type==='hit'&&e.other===p.id&&e.power>.5)say('Hard hit · '+r.name,.8,2)
    if(r===p&&e.power>.22&&['hit','wall','debris','wreck'].includes(e.type)){
      if(usePad)try{
        pad?.vibrationActuator?.playEffect('dual-rumble',{duration:110+e.power*130,strongMagnitude:e.power*.72,weakMagnitude:e.power*.68})?.catch(()=>{})
      }catch{}
      if(p.hp<25)say('Chariot failing',1.1,2)
    }
  }
  const map=$('map').getContext('2d')
  function drawMap(hero){
    if(!showMap)return
    map.clearRect(0,0,360,124)
    map.beginPath()
    map.roundRect(20,22,320,80,40)
    map.strokeStyle='#2f1716ee';map.lineWidth=20;map.stroke()
    map.strokeStyle='#d8a468';map.lineWidth=2;map.stroke()
    map.fillStyle='#fff5d8';map.fillRect(58,90,4,24)
    function dot(obj,color,active=false,square=false){
      // Map the straight and the circular ends separately. A small lane
      // offset helps distinguish runners at the rail from their carts.
      const p=CircusArena.track(obj.s),radius=40+(obj.x||0)*.45
      const x=60+(p.z-RADIUS*p.d)*240/STRAIGHT+radius*p.d,y=62+radius*p.c
      map.beginPath()
      if(!color){
        map.strokeStyle='#75191a';map.lineWidth=4
        map.moveTo(x-6,y-6);map.lineTo(x+6,y+6);map.moveTo(x-6,y+6);map.lineTo(x+6,y-6);map.stroke()
        return
      }
      if(square)map.rect(x-7,y-7,14,14)
      else map.arc(x,y,active?10:7,0,Math.PI*2)
      map.fillStyle=color;map.fill()
      map.strokeStyle=active?(square?'#ffda73':'#fff'):'#341919';map.lineWidth=active?5:2;map.stroke()
    }
    for(const w of state.wrecks)dot(w)
    for(const r of state.racers){
      if(r.out||r===hero)continue
      if(r.walk&&!r.broken)dot(r,r.color,false,true)
      dot(r.walk||r,r.color)
    }
    if(!hero.out&&hero.walk&&!hero.broken)dot(hero,hero.color,true,true)
    if(!hero.out)dot(hero.walk||hero,hero.color,true)
  }
  function laurelHint(p,target){
    const button=$('laurel'),w=p.walk
    button.hidden=!target
    $('hud').classList.toggle('hunt',!!target)
    if(!target)return ''
    const {kind,distance,ready,id}=target
    const label={grab:'Grab',bank:'Bank',steal:'Steal'}[kind]
    const name=kind==='steal'?teams[id].name:kind==='grab'?'Laurel':'At cart'
    const guard=kind==='steal'?state.racers[id].walk?.guard:0
    text('laurelAction',(touch?'':(usePad?PadInput.keyName(pad,5):'E')+' · ')+label)
    text('distance',ready?name:Math.ceil(distance)+' m')
    $('bearing').hidden=ready
    if(!ready){
      const angle=Math.atan2(target.x-w.x,CircusRace.walkDistance(w,target))
      $('bearing').style.transform='rotate('+angle.toFixed(2)+'rad)'
    }
    if(button.disabled!==!ready)button.disabled=!ready
    if(kind==='steal')return ready?'Steal from '+name:guard&&distance<4?name+' guarded · '+guard.toFixed(1)+'s':'Chase '+name
    if(kind==='bank')return ready?'Bank or board':w.guard>0?'Guarded · '+w.guard.toFixed(1)+'s':'Run the laurel to your cart'
    return ready?'Grab the laurel':'Gold wreaths repair your cart'
  }
  function movementHint(p,target){
    const w=p.walk,spare=p.broken&&w.x>=CircusRace.RESERVE_X&&!w.stun&&!w.roll
    const available=CircusRace.canMount(p)||spare
    const toggle=touch?'':(usePad?PadInput.keyName(pad,2):'F')+' · '
    text('mount',toggle+(p.stopping?'Cancel stop':!w?'Get out':p.broken?'Claim spare':'Get in'))
    $('mount').classList.toggle('available',!!available)
    $('mount').classList.toggle('wait',p.stopping)
    const blocked=!!(count>0||w&&!available)
    if($('mount').disabled!==blocked)$('mount').disabled=blocked
    $('recall').hidden=!w||p.runaway||p.broken||p.startRun||CircusRace.mountDistance(p)<=3.4
    text('recall',(touch?'':(usePad?PadInput.keyName(pad,1):'R')+' · ')+(w?.laurel?'Drop & return':'Return'))
    const hint=laurelHint(p,target)
    if(p.stopping)return 'Reining in…'
    if(!w)return ''
    if(p.runaway)return 'Team running loose · '+Math.ceil(CircusRace.mountDistance(p))+' m'
    if(w.stun)return p.broken?'Wrecked · Find the right wall':'Getting up…'
    if(w.recall)return 'Stand still · '+w.recall.toFixed(1)+'s'
    if(hint)return hint
    if(available)return toggle+(spare?'Claim spare':'Get in')
    if(p.broken)return 'Spare team · Run right ›'
    if(p.startRun&&count>0)return 'Run forward at the horn'
    return 'Your team  ·  '+Math.ceil(CircusRace.mountDistance(p))+' m'
  }
  function display(){
    const p=following||state.player,w=p.walk,turn=p.s%(LENGTH/2),meter=w||p
    if(walking!==!!w){
      walking=!!w;resetStick();pointers.clear();wide?.clear()
      for(const b of all('.held'))b.classList.remove('held')
      hints()
    }
    $('hud').classList.toggle('walking',walking)
    $('hud').classList.toggle('ended',state.done)
    $('hud').classList.toggle('watching',!!following)
    $('watch').hidden=!following
    if(following){
      const me=state.player
      text('yourResult',me.finished?'Finished #'+me.place:me.retired?'Retired':'Wrecked')
      text('watchName','Watching '+p.name)
      text('watchNext',touch?'Next ›':usePad?PadInput.keyName(pad,0)+' · Next':'Tab · Next')
    }
    if(shared){
      text('liveDetail',state.remaining<=60?Math.ceil(state.remaining)+'s left':p.name)
    }
    text('lap','Lap '+min(state.laps,floor(p.s/LENGTH)+1)+' / '+state.laps)
    text('place',p.out?'Out':p.place+'/8')
    text('clock',clock(p.finishTime||p.wreckTime||state.time))
    const target=w&&CircusRace.laurelTarget(state,p)
    text('pace',String(target?p.laurels:round((w?Math.hypot(w.vx,w.vy):p.speed)*3.6)))
    text('paceUnit',target?'Laurels':'km/h')
    text('countdown',count>0?String(Math.ceil(count)):state.time<.54?'GO':'')
    text('energy',!w&&p.winded?'Winded':'Stamina')
    text('powerLabel',w?'Roll':'Bash')
    const ready=!state.done&&!meter.stun&&!meter.cooldown&&(w?w.stamina>=20:p.speed>4&&!p.stopping)
    text('recharge',meter.cooldown?meter.cooldown.toFixed(1)+'s':ready?'Ready':'—')
    text('healthLabel',p.wheels===1||p.wheels===2?'1 wheel':p.horses!=null&&p.horses!==15?'Harness':'Chariot')
    $('health').style.transform='scaleX('+p.hp*.01+')'
    $('stamina').style.transform='scaleX('+meter.stamina*.01+')'
    let left=false,right=false,obstacle=false
    if(!w)for(const r of state.racers){
      if(r===p||r.finished||r.out||r.walk)continue
      const delta=r.s-p.s,d=delta-LENGTH*round(delta/LENGTH)
      if(abs(d)<4.8&&abs(r.x-p.x)<6.85){
        if(r.x<p.x)left=true
        else right=true
      }
    }
    for(const r of state.wrecks){
      const delta=r.s-p.s,d=delta-LENGTH*round(delta/LENGTH)
      if(d>4&&d<32&&abs(r.x-p.x)<3.9)obstacle=true
    }
    text('alertL',ready&&left?'‹ '+(touch?'Bash':usePad?PadInput.keyName(pad,4):'Q'):'')
    text('alertR',ready&&right?(touch?'Bash':usePad?PadInput.keyName(pad,5):'E')+' ›':'')
    const hint=following||state.done?'':movementHint(p,target)
    if(target)repairHint=true
    if(!repairHint&&state.laurels&&!state.done&&!following&&!w&&!p.stopping&&p.hp<=70&&notice<=0&&!obstacle&&turn<STRAIGHT-37){
      repairHint=true
      say('Get out to repair with laurels',2)
    }
    if(notice<=0)text('announcement',hint||(following?'':obstacle?'Wreck ahead':turn>STRAIGHT-37&&turn<STRAIGHT&&p.speed>15.5?'Rein in for the turn':''))
    drawMap(p)
  }
  function refreshMix(){
    for(const input of all('#sliders input')){
      const value=round(opts.mix[input.id]*100)
      input.value=value
      input.nextElementSibling.value=value+'%'
    }
  }
  for(const [id,name] of Object.entries({master:'Master',team:'Horses',rivals:'Rivals',crowd:'Crowd',horns:'Horns',impact:'Crashes'})){
    const label=document.createElement('label'),input=document.createElement('input')
    label.textContent=name
    input.id=id;input.type='range';input.min=0;input.max=100;input.step=5
    input.oninput=()=>{
      opts.mix[id]=Number(input.value)/100
      if(id==='master')opts.muted=false
      refreshMix();apply()
    }
    label.append(input,document.createElement('output'))
    $('sliders').append(label)
  }
  refreshMix()
  for(const b of all('[data-action]'))b.onclick=()=>({close:back,restart:shared?returnToRoom:()=>start(),home})[b.dataset.action]()
  for(const b of all('[data-open]'))b.onclick=()=>{
    opener=usePad||b.matches(':focus-visible')?b:null
    panel(b.dataset.open)
    if(opener)$(dialog).querySelector('.topics [aria-pressed=true],nav a')?.focus()
  }
  for(const button of all('.topics button'))button.onclick=()=>{
    for(const tab of button.parentElement.children){
      tab.setAttribute('aria-pressed',String(tab===button))
      $(tab.getAttribute('aria-controls')).hidden=tab!==button
    }
    button.closest('section').scrollTop=0
    $(button.getAttribute('aria-controls')).scrollTop=0
  }
  for(const b of all('[data-value]'))b.onclick=()=>{
    const key=b.parentElement.id
    opts[key]=key==='footStart'?b.dataset.value==='foot':key==='laps'?Number(b.dataset.value):b.dataset.value
    apply();hints()
  }
  for(const id of ['prev','next'])$(id).onclick=()=>{
    opts.team=(opts.team+(id==='next'?1:7))%8;apply()
  }
  $('camera').onclick=$('view').onclick=cycleCamera
  $('detail').onclick=()=>{
    opts.detail=quality[(quality.indexOf(opts.detail)+1)%quality.length]
    apply();arena?.resize()
  }
  $('gore').onclick=()=>{opts.blood=!opts.blood;apply()}
  $('shake').onclick=()=>{opts.shake=!opts.shake;apply()}
  $('mute').onclick=$('sound').onclick=mute
  $('start').onclick=()=>start()
  $('pause').onclick=pause
  $('resume').onclick=resume
  function changeDevice(isPad,isTouch){
    if(usePad===isPad&&touch===isTouch)return
    if(!isTouch)wide?.clear()
    usePad=isPad;touch=isTouch;hints()
  }
  window.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch')changeDevice(false,true)
    if(phase==='race')sound.unlock()
  },true)
  // A second finger on the action button while steering may never fire
  // click. Act on touch-down, with click reserved for mouse and keyboard.
  for(const [id,command] of [['mount','toggle'],['recall','recall'],['laurel','use']]){
    const button=$(id)
    button.onpointerdown=e=>{
      if(e.pointerType!=='touch'||button.disabled)return
      e.preventDefault()
      action=command
    }
    button.addEventListener('touchend',e=>{if(!(window.visualViewport?.scale>1.01)&&e.cancelable)e.preventDefault()},{passive:false})
    button.onclick=e=>{if(e.pointerType!=='touch')action=command}
  }
  function moveStick(e){
    if(e.pointerId!==stickId)return
    const box=stick.getBoundingClientRect(),radius=box.width*.31
    const x=e.clientX-box.left-box.width/2,y=box.top+box.height/2-e.clientY
    const dist=max(radius,Math.hypot(x,y))
    stickX=x/dist;stickY=y/dist
    stick.firstElementChild.style.transform='translate('+stickX*radius+'px,'+-stickY*radius+'px)'
  }
  stick.onpointerdown=e=>{
    if(stickId!==null)return
    e.preventDefault();stickId=e.pointerId;stick.setPointerCapture(stickId)
    moveStick(e)
  }
  stick.onpointermove=moveStick
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
    if(e.pointerId===stickId)resetStick()
  }
  const holdButtons=all('[data-hold]')
  function hold(id,name){
    if(name)pointers.set(id,name)
    else pointers.delete(id)
    const down=new Set(pointers.values())
    for(const el of holdButtons)el.classList.toggle('held',down.has(el.dataset.hold))
  }
  for(const el of holdButtons){
    const name=el.dataset.hold
    el.onpointerdown=e=>{
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      hold(e.pointerId,name)
      if(name==='roll')action='roll'
      if(name==='bashL'||name==='bashR')impulse=name==='bashL'?-1:1
    }
    // Allow either thumb to slide within its own pair. Crossing a bash or
    // roll button while adjusting the pedals must never fire that action.
    const pair=name==='left'||name==='right'?['left','right']:
      name==='push'||name==='brake'?['push','brake']:null
    if(pair)el.onpointermove=e=>{
      const active=pointers.get(e.pointerId)
      if(!active)return
      const next=document.elementFromPoint(e.clientX,e.clientY)?.dataset.hold
      if(next!==active&&pair.includes(next))hold(e.pointerId,next)
    }
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
      if(pointers.has(e.pointerId))hold(e.pointerId,null)
    }
  }
  $('touch').addEventListener('contextmenu',e=>e.preventDefault())
  for(const name of ['touchstart','touchmove','touchend','gesturestart','gesturechange']){
    $('touch').addEventListener(name,e=>{if(!(window.visualViewport?.scale>1.01)&&e.cancelable)e.preventDefault()},{passive:false})
  }
  window.addEventListener('keydown',e=>{
    if(Cockpit.isOpen||e.ctrlKey||e.metaKey||e.altKey)return
    const k=e.code
    if(e.repeat||e.defaultPrevented)return
    if(k==='Escape'||k==='KeyP'&&['race','paused'].includes(phase)){e.preventDefault();back();return}
    if(phase!=='race'){
      const arrow=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].indexOf(k)
      if(arrow!==-1&&document.activeElement.id!=='roomCode'){
        e.preventDefault()
        changeDevice(false,false)
        padMenu([12+arrow])
        return
      }
      if(k==='Enter'&&document.activeElement===document.body){
        if(!dialog)start()
        else if(dialog==='paused')resume()
        else if(dialog==='results')$('raceAgain').click()
        else if(dialog==='lobby')($('waiting').hidden?$('hostRoom'):$('launch')).click()
        else back()
      }
      return
    }
    if(state.done)return
    if(k.startsWith('Arrow')||k==='Space')e.preventDefault()
    changeDevice(false,false)
    sound.unlock()
    keys.add(k)
    if(k==='Tab'&&following){e.preventDefault();watch(true);return}
    if(k==='KeyF')action='toggle'
    if(k==='KeyR')action='recall'
    if(k==='Space')action='roll'
    if(k==='KeyQ')impulse=-1
    if(k==='KeyE')rightAction()
    if(k==='KeyC')cycleCamera()
    if(k==='KeyM')mute()
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  function rightAction(){
    if(!state.player.walk)impulse=1
    else if(state.laurels&&!state.player.startRun&&!state.player.broken)action='use'
  }
  function padMenu(pressed){
    if(pressed.includes(1))return back()
    if(pressed.includes(9)){
      if(!dialog)return start()
      if(dialog==='paused')return resume()
    }
    const dir=pressed.find(i=>i>=12&&i<=15)
    if(!dir&&!pressed.includes(0))return
    const root=$(dialog||'home')
    const items=[...root.querySelectorAll('a,button,input')].filter(el=>el.getClientRects().length&&!el.disabled)
    if(!items.length)return
    const current=items.includes(document.activeElement)?document.activeElement:
      items.find(el=>el.classList.contains('primary'))||items[0]
    if(!dir){
      if(current.id==='roomCode')current.focus()
      else if(current.type!=='range')current.click()
      return
    }
    const n=dir===12||dir===14?-1:1
    if(current.type==='range'){
      if(dir>=14){
        current.value=Number(current.value)+5*n
        current.oninput()
      }else items[items.indexOf(current)+n]?.focus()
      return
    }
    if(dialog==='guide'&&dir<14){
      const article=root.querySelector('div[id]:not([hidden])'),before=article.scrollTop
      article.scrollTop+=n*article.clientHeight*.6
      if(article.scrollTop!==before)return
    }
    // Step across a row or choose the nearest column in the adjacent row.
    const center=el=>{
      const r=el.getBoundingClientRect()
      return {x:r.left+r.width/2,y:r.top+r.height/2}
    }
    const {x,y}=center(current)
    let next=current,score=Infinity
    for(const item of items){
      const c=center(item),dx=c.x-x,dy=c.y-y
      const sameRow=abs(dy)<10
      if(dir>=14?!sameRow||dx*n<=0:sameRow||dy*n<=0)continue
      const distance=abs(dy)*20+abs(dx)
      if(distance<score){score=distance;next=item}
    }
    next.focus()
  }
  const profile=PadInput.profile(false),layout=PadInput.layout()
  function gamepad(now){
    if(document.hidden||!navigator.getGamepads)return
    let current
    try{current=Array.from(navigator.getGamepads()).find(p=>p?.connected)}catch{return}
    if(!current){
      if(pad&&usePad){pause();changeDevice(false,navigator.maxTouchPoints>0)}
      previous=[];padInput=null;pad=null;return
    }
    const held=[]
    for(let i=0;i<16;i++)if(PadInput.value(current,i)>.48)held.push(i)
    const pressed=pad?held.filter(i=>!previous.includes(i)):[]
    pad=current;previous=held
    if(Cockpit.isOpen)return Cockpit.pad(pressed,held,now)
    const sample=PadInput.read(current,layout,profile)
    if(pressed.length||abs(sample.walkY)>.16||abs(sample.turn)>.16||sample.gas>.15||sample.brake>.15)changeDevice(true,false)
    if(phase!=='race')return padMenu(pressed)
    padInput=usePad?sample:null
    if(pressed.includes(9))return pause()
    if(pressed.includes(15))return Cockpit.open()
    if(pressed.includes(12))Cockpit.zoom(5)
    if(pressed.includes(13))Cockpit.zoom(-5)
    if(pressed.includes(14))Cockpit.zoom(0)
    if(pressed.includes(3))cycleCamera()
    if(following){if(pressed.includes(0))watch(true);return}
    if(pressed.includes(2))action='toggle'
    if(pressed.includes(1))action='recall'
    if(pressed.includes(0))action='roll'
    if(pressed.includes(4))impulse=-1
    if(pressed.includes(5))rightAction()
  }
  function read(){
    const holds=new Set(pointers.values())
    const right=keys.has('KeyD')||keys.has('ArrowRight')||holds.has('right')
    const left=keys.has('KeyA')||keys.has('ArrowLeft')||holds.has('left')
    const brake=keys.has('KeyS')||keys.has('ArrowDown')||holds.has('brake')
    const push=keys.has('KeyW')||keys.has('ArrowUp')||holds.has('push')
    const sprint=keys.has('ShiftLeft')||keys.has('ShiftRight')||holds.has('sprint')
    const onFoot=!!state.player.walk
    return {
      steer:right-left||rein||padInput?.turn||0,
      brake:brake?1:max(0,-pace)||padInput?.brake||0,
      push:(onFoot?sprint:push)?1:max(0,pace)||padInput?.gas||0,bash:impulse,action,
      walkX:right-left||stickX||padInput?.walkX||0,walkY:push-brake||stickY||padInput?.walkY||0
    }
  }
  function interrupted(){
    clear()
    if(phase==='race'&&state.done)results()
    else pause()
  }
  window.addEventListener('blur',interrupted)
  window.addEventListener('pagehide',interrupted)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupted()})
  function resize(){wide?.clear();if(arena){arena.resize();arena.draw(viewState(),0)}}
  window.addEventListener('resize',resize)
  window.visualViewport?.addEventListener('resize',resize)
  const tick=1/90
  function drain(){
    for(const e of state.events)event(e)
    state.events.length=0
  }
  function frame(now){
    gamepad(now)
    // Room time is authoritative even with a dialog covering the track.
    if(shared&&phase==='paused'){
      count=net.advance(null,now)
      state.events.length=0
      $('retire').hidden=!!(state.player.out||state.player.finished||count>0)
      if(net.ended)results()
    }
    if(phase==='race'&&!document.hidden){
      const real=last?(now-last)/1000:0,dt=max(0,min(real,.12))
      last=now
      if(!state.done)arena.cadence(real)
      if(notice>0)notice-=dt
      const prior=Math.ceil(count)
      if(shared){
        count=net.advance(state.player.out||state.player.finished?null:read(),now)
        action=null;impulse=0
        drain();watch()
        if(net.ended)after+=dt
      }else if(count>0){
        count=max(0,count-dt)
        action=null;impulse=0
      }else{
        if(state.done)after+=dt
        const slow=state.player.out&&after<1.8
        acc+=slow?dt*.62:dt
        const input=read()
        while(acc>=tick){
          CircusRace.step(state,input,tick,state.done)
          input.bash=impulse=0
          input.action=action=null
          acc-=tick
          drain()
        }
      }
      if(Math.ceil(count)!==prior)sound.event({type:'countdown',count:Math.ceil(count)},state)
      const view=viewState()
      sound.update(view,dt)
      display()
      arena.draw(view,!shared&&state.player.out&&after<1.8?dt*.62:dt)
      if(after>(!shared&&state.player.out?2.65:1.1))results()
    }
    requestAnimationFrame(frame)
  }
  Cockpit.init({
    arena:true,touch,
    available:()=>!dialog&&(phase==='home'||phase==='race'&&!state.done),
    beforeOpen(){
      resumeOnClose=phase==='race'
      clear()
      if(!resumeOnClose)return
      if(shared)net.advance(null)
      phase='paused'
      sound.pause(true)
    },
    afterClose(){
      clear()
      if(resumeOnClose&&phase==='paused'&&!dialog)resume()
      resumeOnClose=false
    },
    change(prefs){
      hints()
      zoom=Cockpit.magnification(prefs.zoom)
      showMap=prefs.map
      if(!arena)return
      arena.zoom=zoom
      if(phase==='paused'){
        arena.draw(viewState(),0)
        drawMap(following||state.player)
      }
    }
  })
  for(const button of all('#controls,[data-controls]'))button.onclick=()=>Cockpit.open()
  apply();hints()
  function openInvite(){
    const match=location.hash.match(/^#room=([a-z2-9]{6})$/i)
    if(phase!=='home'||net.room)return
    const invite=match?.[1].toUpperCase(),saved=net.saved
    if(saved&&(!invite||invite===saved)){
      lobby(saved)
      connect(true,true)
    }else if(invite)lobby(invite)
  }
  openInvite()
  window.addEventListener('hashchange',openInvite)
  requestAnimationFrame(frame)
})()
