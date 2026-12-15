'use strict'
const menu=document.querySelector('main'),touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches
const qualities=['Auto','Low','High']
const levels={
  basic:'Light scuffs and small handling penalties. No retirements.',
  medium:'Impacts can cost a wing or puncture a tire. You can still finish.',
  hardcore:'Full damage. Wheel loss, mechanical failures and rare fires can end your race.'
}
function pref(key,fallback){try{return localStorage.getItem('pf.'+key)||fallback}catch{return fallback}}
function store(key,v){try{localStorage.setItem('pf.'+key,v)}catch{}}
let level=pref('damage','medium'),quality=pref('quality','Auto'),angled=pref('camera','angled')!=='flat'
if(!Object.hasOwn(levels,level))level='medium'
if(!qualities.includes(quality))quality='Auto'
let state='grid',steer=0,gas=0,keys={},audio,osc,gain,sfx=pref('sound','on')!=='off'
let last=performance.now(),carry=0,menuArtDirty=true
$('pads').hidden=!touch
$('help').textContent=touch?'Left thumb steers  •  Hold Accelerate or Brake':'← →  Steer     •     ↑  Accelerate     •     ↓  Brake     •     P  Pause'
function time(){let n=Math.floor(clock*100);return Math.floor(n/6000)+':'+((n%6000)/100).toFixed(2).padStart(5,'0')}
function settings(){
  for(const b of document.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',String(level===b.dataset.level))
  $('hint').textContent=levels[level]
  $('angle').querySelector('strong').textContent=angled?'Angled':'Flat'
  $('quality').querySelector('strong').textContent=quality
  $('sound').textContent=sfx?'SFX ON':'SFX OFF'
  dirty=true
}
for(const b of document.querySelectorAll('[data-level]'))b.onclick=()=>{
  level=b.dataset.level;store('damage',level);settings()
}
$('angle').onclick=()=>{angled=!angled;store('camera',angled?'angled':'flat');settings()}
$('quality').onclick=()=>{quality=qualities[(qualities.indexOf(quality)+1)%3];store('quality',quality);sizeScreen();settings()}
$('sound').onclick=()=>{sfx=!sfx;store('sound',sfx?'on':'off');settings()}
const stick=$('left'),pedals=[$('accelerate'),$('brake')]
function updatePedals(){
  gas=pedals[1].pid!=null?-1:pedals[0].pid!=null?1:0
  for(const el of pedals)el.setAttribute('aria-pressed',String(el.pid!=null))
}
function centerStick(){
  steer=0
  stick.querySelector('b').style.transform=''
}
function clearInput(){
  keys={}
  for(const el of [stick,...pedals])el.pid=null
  centerStick()
  updatePedals()
}
function holdControl(el,press,release){
  el.onpointerdown=e=>{
    if(state!=='run'||el.pid!=null)return
    el.setPointerCapture(e.pointerId)
    el.pid=e.pointerId
    press(e)
  }
  el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{
    if(e.pointerId!==el.pid)return
    el.pid=null
    release()
  }
}
function moveStick(e){
  if(stick.pid!==e.pointerId)return
  const r=stick.getBoundingClientRect()
  const raw=e.clientX-r.left-r.width/2
  steer=Math.sign(raw)*clamp((abs(raw)-4)/44,0,1)
  stick.querySelector('b').style.transform='translateX('+steer*48+'px)'
}
holdControl(stick,moveStick,centerStick)
stick.onpointermove=moveStick
for(const el of pedals)holdControl(el,updatePedals,updatePedals)
function startSound(){
  if(!audio&&window.AudioContext){
    audio=new AudioContext();osc=audio.createOscillator();gain=audio.createGain()
    gain.gain.value=0;osc.type='triangle';osc.connect(gain).connect(audio.destination);osc.start()
  }
  audio?.resume().catch(()=>{})
}
function effects(){
  if(!gain)return
  gain.gain.value=sfx&&!me.d.out&&!me.d.cut?.034:0
  osc.frequency.value=90+me.v*3+(me.v%15)*8+me.d.drive*20*sin(clock*58)
  if(sfx&&impactPulse>.06){
    const crash=audio.createOscillator(),vol=audio.createGain(),now=audio.currentTime
    crash.type=me.d.blast?'sawtooth':'triangle'
    crash.frequency.setValueAtTime(180,now);crash.frequency.exponentialRampToValueAtTime(28,now+.18)
    vol.gain.setValueAtTime(impactPulse*.18,now);vol.gain.exponentialRampToValueAtTime(.0001,now+(me.d.blast?.9:.35))
    crash.connect(vol).connect(audio.destination);crash.start();crash.stop(now+1)
  }
  impactPulse=0
}
function play(restart=false){
  if(state!=='paused'||restart)reset(level)
  clearInput();state='run';menu.hidden=true;$('hud').hidden=false
  samples=frameSum=carry=0;last=performance.now()
  startSound()
}
function showMenu(next){
  if(next==='grid')reset(level)
  if(gain)gain.gain.value=0
  state=next;dirty=true;clearInput()
  const grid=state==='grid',paused=state==='paused'
  menu.hidden=false;$('hud').hidden=true;menu.classList.toggle('results',!grid)
  $('report').hidden=grid;$('setup').hidden=paused
  $('again').hidden=!paused;$('back').hidden=!paused
  $('title').innerHTML=grid?'POCKET<br><em>FORMULA</em>':paused?'PAUSED':state==='retired'?'RETIRED':'FINISH <em>P'+position()+'</em>'
  $('info').textContent=grid?'1 LAP  /  6 CARS  /  7.004 KM':time()+'  /  '+(paused?'P'+position()+' OF 6':state==='retired'?max(0,Math.round(me.s))+' M  /  DNF':'1 LAP')
  $('start').innerHTML=(grid?'Start race':paused?'Resume':'Race again')+' <span>➜</span>'
  if(!grid){carReport();menuArtDirty=true}
  settings()
}
function pause(){if(state==='run')showMenu('paused')}
$('start').onclick=()=>play();$('again').onclick=()=>play(true);$('pause').onclick=pause
$('back').onclick=()=>showMenu('grid')
onkeydown=e=>{
  if(e.repeat)return
  if(['KeyP','Escape'].includes(e.code)){if(state==='run')pause();else if(state==='paused')play();return}
  if((e.code==='Space'||e.code==='Enter')&&state!=='run'&&e.target.tagName!=='BUTTON'){e.preventDefault();play();return}
  keys[e.code]=1
}
onkeyup=e=>delete keys[e.code];onblur=pause
document.onvisibilitychange=()=>{if(document.hidden)pause()}
onresize=sizeScreen
function frame(now){
  const dt=max(0,(now-last)/1000);last=now
  if(state==='run'){
    sampleFrame(dt)
    const turn=clamp(steer+!!(keys.ArrowRight||keys.KeyD)-!!(keys.ArrowLeft||keys.KeyA),-1,1)
    const throttle=clamp(gas+!!(keys.ArrowUp||keys.KeyW)-!!(keys.ArrowDown||keys.KeyS),-1,1)
    carry+=min(.25,dt)
    while(carry>=1/90&&state==='run'){
      const finish=simulate(1/90,turn,throttle)
      carry-=1/90
      if(finish)showMenu(finish)
    }
    if(state==='run'){effects();drawHud()}
  }
  if(state==='run'||dirty){drawWorld(clock+retireTime);dirty=false}
  if(state!=='run'&&state!=='grid'&&menuArtDirty){inspectCar(clock+retireTime);menuArtDirty=false}
  requestAnimationFrame(frame)
}
sizeScreen();showMenu('grid')
requestAnimationFrame(frame)
