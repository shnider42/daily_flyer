'use strict'
;(()=>{
  const $=id=>document.getElementById(id)
  const all=sel=>[...document.querySelectorAll(sel)]
  const {min,max,abs,floor,round}=Math
  const {teams,LENGTH,STRAIGHT}=CircusRace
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
    laps:valid('laps',[1,3,7],3),team:valid('team',teams.map((_,i)=>i),0),
    difficulty:valid('difficulty',levels,'normal'),camera:valid('camera',views,'Chase'),
    detail:valid('detail',quality,'Auto'),blood:saved.blood!==false,
    shake:saved.shake??!matchMedia('(prefers-reduced-motion: reduce)').matches,muted:!!saved.muted,
    mix:{master:.8,team:1,rivals:.8,crowd:.85,horns:.9,impact:1}
  }
  for(const k in opts.mix)if(Number.isFinite(saved.mix?.[k]))opts.mix[k]=clamp(saved.mix[k])
  const sound=new CircusAudio()
  let phase='home',dialog='',state,arena,count,acc,last,after,notice=0,noticePriority=0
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
  const bestKey=()=>['best',opts.difficulty,opts.laps].join('.')
  function apply(){
    const current=teams[opts.team]
    text('driver',current.name)
    $('driver').style.setProperty('--team',current.color)
    for(const name of ['laps','difficulty']){
      for(const b of all('#'+name+' button'))b.setAttribute('aria-pressed',b.dataset.value===String(opts[name]))
    }
    const best=load(bestKey())
    text('best','8 teams  /  '+(opts.laps*LENGTH/1000).toFixed(2)+' km  /  '+(best?'Best '+clock(best):'Solo race'))
    text('detail','Detail · '+opts.detail)
    text('camera','View · '+opts.camera)
    text('gore','Blood · '+(opts.blood?'On':'Off'))
    text('shake','Shake · '+(opts.shake?'On':'Off'))
    $('sound').classList.toggle('muted',opts.muted||!opts.mix.master)
    $('sound').setAttribute('aria-pressed',String(!opts.muted&&!!opts.mix.master))
    sound.setMix({...opts.mix,master:opts.muted?0:opts.mix.master})
    write('setup',opts)
  }
  function hints(){
    $('hud').classList.toggle('touch',touch)
    const tip=usePad?'Stick steer    ·    RT surge    ·    LT rein in    ·    LB / RB bash':
      'A/D steer    ·    W surge    ·    S rein in    ·    Q/E bash'
    text('tip',touch?'Hold an arrow to steer. Bash a rival alongside you.':tip)
    text('keys',tip)
  }
  function clear(){
    keys.clear();pointers.clear();impulse=0;padInput=null
    for(const b of all('.held'))b.classList.remove('held')
  }
  function panel(id=''){
    dialog=id
    $('shade').hidden=!id
    $('home').inert=$('hud').inert=!!id
    for(const el of all('section'))el.hidden=el.id!==id
    if(id)$(id).scrollTop=0
    document.activeElement?.blur()
    clear()
  }
  function home(){
    phase='home'
    sound.pause(true)
    $('home').hidden=false
    $('hud').hidden=true
    panel();apply();hints()
  }
  function start(){
    panel()
    sound.unlock();sound.pause(false)
    if(!arena)arena=new CircusArena($('arena'),opts)
    else arena.reset()
    state=CircusRace.create(opts)
    phase='race';count=3;acc=0;last=0;after=0;notice=0;noticePriority=0
    $('home').hidden=true
    $('hud').hidden=false
    text('announcement','')
    sound.event({type:'countdown',count:3},state)
    display()
    arena.draw(state,0)
  }
  function pause(){
    if(phase!=='race'||state.done)return
    phase='paused';sound.pause(true);panel('paused')
  }
  function resume(){
    panel();phase='race';sound.unlock();sound.pause(false);last=0
  }
  function back(){
    if(dialog==='settings'||dialog==='guide')panel(phase==='paused'?'paused':'')
    else if(phase==='paused')resume()
    else if(phase==='results')home()
    else pause()
  }
  function results(){
    phase='results'
    sound.pause(true)
    $('hud').hidden=true
    panel('results')
    const p=state.player,best=load(bestKey())
    const record=p.finished&&(!best||p.finishTime<best)
    if(record)write(bestKey(),p.finishTime)
    text('verdict',p.name+'  /  '+(p.out?'Retired':record?'Personal best':'Finish'))
    text('resultName',p.out?'Chariot destroyed':p.place===1?'Victory':'Place '+p.place+' of 8')
    const stats=[clock(p.finishTime||p.wreckTime||state.time),p.kills+' rival'+(p.kills===1?'':'s')+' wrecked']
    if(p.bestLap)stats.push('Best lap '+clock(p.bestLap))
    text('resultDetails',stats.join('  ·  '))
    $('standings').replaceChildren(...state.racers.slice().sort((a,b)=>a.place-b.place).map(r=>{
      const row=document.createElement('div')
      if(r===p)row.className='mine'
      const score=r.out?'Wrecked':r.finished?clock(r.finishTime):'Racing · Lap '+(floor(r.s/LENGTH)+1)
      for(const value of [r.place,r.name+(r===p?' (you)':''),score]){
        const cell=document.createElement('span')
        cell.textContent=value;row.append(cell)
      }
      return row
    }))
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
    opts.muted=!opts.muted
    if(!opts.muted&&!opts.mix.master){opts.mix.master=.78;refreshMix()}
    sound.unlock();apply()
  }
  function event(e){
    sound.event(e,state)
    arena.event(e,state)
    const r=state.racers[e.id],p=state.player
    if(e.type==='wreck')say(r===p?'Chariot destroyed':e.other===p.id?'You wrecked '+r.name:r.name+' is out',1.6,r===p?5:3)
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
  function drawMap(){
    map.clearRect(0,0,360,110)
    map.beginPath()
    map.roundRect(20,15,320,80,40)
    map.strokeStyle='#2f1716ee';map.lineWidth=20;map.stroke()
    map.strokeStyle='#d8a468';map.lineWidth=2;map.stroke()
    map.fillStyle='#fff5d8';map.fillRect(58,83,4,24)
    for(const r of [...state.racers.filter(r=>r!==state.player),state.player]){
      const p=CircusArena.track(r.s),x=60+p.z*240/STRAIGHT,y=55+(p.x+32)*1.25
      if(r.out){
        map.strokeStyle='#75191a';map.lineWidth=4
        map.beginPath();map.moveTo(x-6,y-6);map.lineTo(x+6,y+6);map.moveTo(x-6,y+6);map.lineTo(x+6,y-6);map.stroke()
      }else{
        const hero=r===state.player
        map.beginPath();map.arc(x,y,hero?10:7,0,Math.PI*2)
        map.fillStyle=r.color;map.fill()
        map.strokeStyle=hero?'#fff':'#341919';map.lineWidth=hero?5:2;map.stroke()
      }
    }
  }
  function display(){
    const p=state.player,turn=p.s%(LENGTH/2)
    text('lap','Lap '+min(state.laps,floor(p.s/LENGTH)+1)+' / '+state.laps)
    text('place',p.out?'Out':p.place+'/8')
    text('clock',clock(p.finishTime||p.wreckTime||state.time))
    text('pace',String(round(p.speed*3.6)))
    text('countdown',count>0?String(Math.ceil(count)):state.time<.54?'GO':'')
    text('energy',p.winded?'Winded':'Stamina')
    text('recharge',p.cooldown?p.cooldown.toFixed(1)+'s':p.speed<=4||p.stun?'—':'Ready')
    $('health').style.transform='scaleX('+p.hp*.01+')'
    $('stamina').style.transform='scaleX('+p.stamina*.01+')'
    let left=false,right=false,obstacle=false
    for(const r of state.racers){
      const delta=r.s-p.s,d=delta-LENGTH*round(delta/LENGTH)
      if(r===p||r.finished)continue
      if(r.out){
        if(d>4&&d<32&&abs(r.x-p.x)<3.9)obstacle=true
      }else if(abs(d)<4.8&&abs(r.x-p.x)<6.85){
        if(r.x<p.x)left=true
        else right=true
      }
    }
    const ready=!state.done&&p.speed>4&&!p.cooldown&&!p.stun
    $('hud').classList.toggle('ended',state.done)
    text('alertL',ready&&left?'‹ '+(touch?'Bash':usePad?'LB':'Q'):'')
    text('alertR',ready&&right?(touch?'Bash':usePad?'RB':'E')+' ›':'')
    if(notice<=0)text('announcement',obstacle?'Wreck ahead':turn>STRAIGHT-37&&turn<STRAIGHT&&p.speed>15.5?'Rein in for the turn':'')
    drawMap()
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
  for(const b of all('[data-action]'))b.onclick=()=>({close:back,restart:start,home})[b.dataset.action]()
  for(const b of all('[data-open]'))b.onclick=()=>panel(b.dataset.open)
  for(const b of all('[data-value]'))b.onclick=()=>{
    const key=b.parentElement.id
    opts[key]=key==='laps'?Number(b.dataset.value):b.dataset.value
    apply()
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
  $('sound').onclick=mute
  $('start').onclick=start
  $('pause').onclick=pause
  $('resume').onclick=resume
  function changeDevice(isPad,isTouch){
    if(usePad===isPad&&touch===isTouch)return
    usePad=isPad;touch=isTouch;hints()
  }
  window.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch')changeDevice(false,true)
    if(phase==='race')sound.unlock()
  },true)
  for(const el of all('[data-hold]')){
    const name=el.dataset.hold
    el.onpointerdown=e=>{
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,name);el.classList.add('held')
      if(name==='bashL'||name==='bashR')impulse=name==='bashL'?-1:1
    }
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
      pointers.delete(e.pointerId)
      if(![...pointers.values()].includes(name))el.classList.remove('held')
    }
  }
  $('touch').addEventListener('contextmenu',e=>e.preventDefault())
  for(const name of ['touchstart','touchmove','touchend','gesturestart','gesturechange']){
    $('touch').addEventListener(name,e=>{if(e.cancelable)e.preventDefault()},{passive:false})
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    const k=e.code
    if(e.repeat)return
    if(k==='Escape'||k==='KeyP'&&['race','paused'].includes(phase)){e.preventDefault();back();return}
    if(phase!=='race'){
      if(k==='Enter'&&document.activeElement===document.body){
        if(!dialog)start()
        else if(dialog==='paused')resume()
        else if(dialog==='results')start()
        else back()
      }
      return
    }
    if(state.done)return
    if(k.startsWith('Arrow')||k==='Space')e.preventDefault()
    changeDevice(false,false)
    sound.unlock()
    keys.add(k)
    if(k==='KeyQ')impulse=-1
    if(k==='KeyE')impulse=1
    if(k==='KeyC')cycleCamera()
    if(k==='KeyM')mute()
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  function padMenu(pressed){
    if(pressed.includes(1))return back()
    if(pressed.includes(9)){
      if(!dialog)return start()
      if(dialog==='paused')return resume()
    }
    const dir=pressed.find(i=>i>=12&&i<=15)
    if(!dir&&!pressed.includes(0))return
    const root=$(dialog||'home')
    const items=[...root.querySelectorAll('a,button,input')].filter(el=>el.getClientRects().length)
    const current=items.includes(document.activeElement)?document.activeElement:root.querySelector('.primary')
    let next=current
    if(!dir){
      if(current.type!=='range')current.click()
      return
    }
    const n=dir===12||dir===14?-1:1
    if(current.type==='range'&&dir>=14){
      current.value=Number(current.value)+5*n
      current.oninput()
    }else next=items[(items.indexOf(current)+n+items.length)%items.length]
    next.focus()
  }
  const profile=PadInput.profile(false),layout=PadInput.layout()
  function gamepad(){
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
    const sample=PadInput.read(current,layout,profile)
    if(pressed.length||abs(sample.turn)>.16||sample.gas>.15||sample.brake>.15)changeDevice(true,false)
    if(phase!=='race')return padMenu(pressed)
    padInput=usePad?sample:null
    if(pressed.includes(9))pause()
    if(pressed.includes(3))cycleCamera()
    if(pressed.includes(4))impulse=-1
    if(pressed.includes(5))impulse=1
  }
  function read(){
    const holds=new Set(pointers.values())
    const right=keys.has('KeyD')||keys.has('ArrowRight')||holds.has('right')
    const left=keys.has('KeyA')||keys.has('ArrowLeft')||holds.has('left')
    const brake=keys.has('KeyS')||keys.has('ArrowDown')||holds.has('brake')
    const push=keys.has('KeyW')||keys.has('ArrowUp')||holds.has('push')
    return {steer:right-left||padInput?.turn||0,brake:brake?1:padInput?.brake||0,push:push?1:padInput?.gas||0,bash:impulse}
  }
  function interrupted(){
    clear()
    if(phase==='race'&&state.done)results()
    else pause()
  }
  window.addEventListener('blur',interrupted)
  window.addEventListener('pagehide',interrupted)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupted()})
  function resize(){if(arena){arena.resize();arena.draw(state,0)}}
  window.addEventListener('resize',resize)
  window.visualViewport?.addEventListener('resize',resize)
  const tick=1/90
  function frame(now){
    gamepad()
    if(phase==='race'&&!document.hidden){
      const real=last?(now-last)/1000:0,dt=max(0,min(real,.12))
      last=now
      if(!state.done)arena.cadence(real)
      if(notice>0)notice-=dt
      if(count>0){
        const prior=Math.ceil(count)
        count=max(0,count-dt)
        if(Math.ceil(count)!==prior)sound.event({type:'countdown',count:Math.ceil(count)},state)
      }else{
        // Brief slow motion keeps a broken wheel and the pursuing
        // chariots in view while the driver hits the ground.
        if(state.done)after+=dt
        const slow=state.player.out&&after<1.8
        acc+=slow?dt*.62:dt
        const input=read()
        while(acc>=tick){
          CircusRace.step(state,input,tick,state.done)
          input.bash=impulse=0
          acc-=tick
          for(const e of state.events)event(e)
          state.events.length=0
        }
      }
      sound.update(state,dt)
      display()
      arena.draw(state,state.player.out&&after<1.8?dt*.62:dt)
      if(after>(state.player.out?2.65:1.1))results()
    }
    requestAnimationFrame(frame)
  }
  apply();hints()
  requestAnimationFrame(frame)
})()
